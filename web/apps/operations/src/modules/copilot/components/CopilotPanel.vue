<template>
  <!-- Columna de chat: la usan la página /copilot y el panel flotante del shell. -->
  <div class="copilot-panel">
    <div
      class="copilot-col"
      @dragenter="drop.onEnter"
      @dragover="drop.onOver"
      @dragleave="drop.onLeave"
      @drop="drop.onDrop"
    >
      <div v-if="drop.dragging.value" class="drop-overlay">
        <v-icon icon="mdi-file-upload-outline" size="48" class="mb-2" />
        <div class="text-subtitle-1">{{ t("copilot.chat.drop_hint") }}</div>
      </div>

      <!-- Transcript -->
      <div ref="scrollEl" class="copilot-transcript">
        <div v-if="store.bubbles.length === 0" class="empty">
          <v-icon
            icon="mdi-robot-happy-outline"
            size="48"
            color="primary"
            class="mb-3"
          />
          <div class="text-h6">{{ t("copilot.chat.empty_title") }}</div>
          <div class="text-body-2 text-medium-emphasis mb-5">
            {{ t("copilot.chat.empty_hint") }}
          </div>

          <div class="suggestions">
            <v-chip
              v-for="s in suggestions"
              :key="s"
              variant="outlined"
              class="ma-1"
              @click="onSend(s)"
            >
              {{ s }}
            </v-chip>
          </div>
        </div>

        <ChatBubble
          v-for="b in store.bubbles"
          :key="b.id"
          :bubble="b"
          @prepare="onPrepare"
        />
      </div>

      <!-- Toolbar row: voice agent toggle + provider chip + clear -->
      <div class="copilot-meta">
        <v-btn
          :color="voiceAgentColor"
          :variant="voiceAgent.state.value === 'connected' ? 'flat' : 'tonal'"
          size="small"
          :prepend-icon="voiceAgentIcon"
          :loading="
            voiceAgent.state.value === 'requesting_permission' ||
            voiceAgent.state.value === 'connecting'
          "
          @click="voiceAgent.toggle()"
        >
          {{ voiceAgentLabel }}
        </v-btn>
        <span
          v-if="voiceAgent.state.value === 'error'"
          class="text-caption text-error ml-2"
        >
          {{ voiceAgentError }}
        </span>
        <v-spacer />
        <v-chip v-if="store.lastProvider" size="x-small" variant="tonal">
          {{ store.lastProvider }}
        </v-chip>
        <v-btn
          v-if="store.bubbles.length"
          variant="text"
          size="small"
          prepend-icon="mdi-broom"
          :disabled="store.sending"
          @click="store.reset()"
        >
          {{ t("copilot.chat.clear") }}
        </v-btn>
      </div>

      <!-- Composer -->
      <div v-if="attachError" class="attach-error text-caption text-error">
        {{ t(attachError) }}
      </div>
      <ChatComposer
        :disabled="store.sending"
        :voice-supported="voice.sttSupported.value"
        :listening="voice.listening.value"
        :attachments="store.pendingAttachments"
        :grouping="store.pendingGrouping"
        @update:grouping="store.setGrouping"
        @send="onSend"
        @mic="onMic"
        @attach="onAttach"
        @remove-attachment="onRemoveAttachment"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";
import { copilotSelection } from "@shared/platform/copilotDock";
import { useChatStore } from "../stores/chat.store";
import { useVoice } from "../composables/useVoice";
import { useCopilotVoiceAgent } from "../composables/useCopilotVoiceAgent";
import {
  isRealtimeVoiceEnabled,
  useCopilotRealtimeVoice,
  type RealtimeVoiceHandlers,
} from "../composables/useCopilotRealtimeVoice";
import { useFileDrop } from "../composables/useFileDrop";
import ChatBubble from "./ChatBubble.vue";
import ChatComposer from "./ChatComposer.vue";

/** false cuando el usuario quitó la etiqueta de contexto del panel. */
const props = withDefaults(defineProps<{ sendContext?: boolean }>(), {
  sendContext: true,
});
const { t, locale } = useI18n();
const store = useChatStore();
const router = useRouter();
const route = useRoute();
const scrollEl = ref<HTMLElement | null>(null);
const voice = useVoice(locale.value);
// Voz del botón: OpenAI Realtime si el servidor la ofrece a esta persona; si no, el agente ElevenLabs.
const elevenLabsAgent = useCopilotVoiceAgent();
const realtimeAgent = useCopilotRealtimeVoice();
const realtimeOn = ref(false);
void isRealtimeVoiceEnabled().then((on) => (realtimeOn.value = on));
const activeAgent = () => (realtimeOn.value ? realtimeAgent : elevenLabsAgent);

let voiceBubbleId = 2_000_000_000 + (Date.now() % 1_000_000_000);
const realtimeHandlers: RealtimeVoiceHandlers = {
  context: () => {
    const { router: _router, locale: lang, currentRoute, selectedIds } = chatContext();
    return { locale: lang.slice(0, 2), current_route: currentRoute, selected_ids: selectedIds };
  },
  add: (role, text, views) => {
    const id = voiceBubbleId++;
    store.bubbles.push({ id, role, text, ...(views ? { views } : {}) });
    return id;
  },
  update: (id, text) => {
    const bubble = store.bubbles.find((b) => b.id === id);
    if (bubble) bubble.text = text;
  },
};

const voiceAgent = {
  state: computed(() => activeAgent().state.value),
  mode: computed(() => activeAgent().mode.value),
  errorMessage: computed(() => activeAgent().errorMessage.value),
  transcript: elevenLabsAgent.transcript,
  toggle: () =>
    realtimeOn.value ? realtimeAgent.toggle(realtimeHandlers) : elevenLabsAgent.toggle(),
};

const voiceTurn = ref(false);

// "ERP Assistant" (ElevenLabs, conversacion de voz en vivo con webhook
// tools del servidor) -- distinto del boton de microfono del composer, que
// solo dicta una frase para enviarla como mensaje de texto.
const voiceAgentLabel = computed(() => {
  switch (voiceAgent.state.value) {
    case "connected":
      return voiceAgent.mode.value === "speaking"
        ? t("copilot.voice_agent.speaking")
        : t("copilot.voice_agent.listening");
    case "requesting_permission":
      return t("copilot.voice_agent.requesting_permission");
    case "connecting":
      return t("copilot.voice_agent.connecting");
    case "error":
      return t("copilot.voice_agent.error");
    default:
      return t("copilot.voice_agent.idle");
  }
});
const voiceAgentError = computed(() => {
  const error = voiceAgent.errorMessage.value;
  if (error === "unsupported_browser") return t("copilot.voice_agent.unsupported");
  if (error === "mic_denied") return t("copilot.voice_agent.mic_denied");
  if (error && ["failed", "user_quota", "quota", "rate_limit"].includes(error))
    return t(`copilot.voice_agent.${error}`);
  return error;
});
const voiceAgentIcon = computed(() =>
  voiceAgent.state.value === "connected" ? "mdi-phone-hangup" : "mdi-headset",
);
const voiceAgentColor = computed(() => {
  switch (voiceAgent.state.value) {
    case "connected":
      return "success";
    case "error":
      return "error";
    default:
      return undefined;
  }
});

let voiceAgentTranscriptCursor = 0;
watch(
  () => voiceAgent.transcript.value.length,
  (len) => {
    for (; voiceAgentTranscriptCursor < len; voiceAgentTranscriptCursor++) {
      const entry = voiceAgent.transcript.value[voiceAgentTranscriptCursor];
      store.bubbles.push({
        // Rango reservado alto para no colisionar con los ids numéricos
        // correlativos del store (mensajes de texto, 1..N).
        id: 1_000_000_000 + voiceAgentTranscriptCursor,
        role: entry.role === "agent" ? "assistant" : "user",
        text: entry.text,
      });
    }
  },
);
watch(
  () => voiceAgent.state.value,
  (now) => {
    if (now === "idle") voiceAgentTranscriptCursor = 0;
  },
);

const suggestions = computed(() => [
  t("copilot.suggestions.today"),
  t("copilot.suggestions.week"),
  t("copilot.suggestions.track"),
  t("copilot.suggestions.contact"),
]);

/** Context for the backend: UI language and current SPA route (path only, no query). */
function chatContext() {
  if (!props.sendContext) return { locale: locale.value, router };
  const selection = copilotSelection.value;
  return {
    locale: locale.value,
    currentRoute: route.path,
    selectedIds: selection.route === route.name ? selection.ids : [],
    router,
  };
}

const attachError = ref<string | undefined>();

async function onSend(message: string): Promise<void> {
  voiceTurn.value = false;
  if (store.pendingAttachments.length > 0) {
    await store.sendWithAttachment(message, chatContext());
  } else {
    await store.send(message, chatContext());
  }
}

/** «Preparar expedición» de una tarjeta de «una expedición por fichero». */
async function onPrepare(bubbleId: number, index: number): Promise<void> {
  voiceTurn.value = false;
  await store.prepareFromBatch(bubbleId, index, chatContext());
}

const ATTACH_ERROR_KEYS = {
  too_large: "copilot.chat.attachment_too_large",
  unsupported_type: "copilot.chat.attachment_unsupported_type",
  too_many: "copilot.chat.attachment_too_many",
  total_too_large: "copilot.chat.attachment_total_too_large",
} as const;

/** Adjunta cada fichero por orden; el aviso es el del último que falló (los válidos sí quedan adjuntos). */
async function onAttach(files: File[]): Promise<void> {
  attachError.value = undefined;
  for (const file of files) {
    const err = await store.attachFile(file);
    if (err) attachError.value = ATTACH_ERROR_KEYS[err];
  }
}

/** Arrastrar y soltar: mismo camino que el botón de adjuntar. */
const drop = useFileDrop(async (files) => {
  if (store.sending) return;
  await onAttach(files);
});

function onRemoveAttachment(index: number): void {
  attachError.value = undefined;
  store.removeAttachment(index);
}

async function onMic(): Promise<void> {
  if (voice.listening.value) {
    voice.stopListening();
    return;
  }
  voice.stopSpeaking();
  const transcript = await voice.listen();
  if (transcript.trim()) {
    voiceTurn.value = true;
    await store.send(transcript, chatContext());
  }
}

watch(
  () => store.sending,
  (now, prev) => {
    if (prev && !now && voiceTurn.value) {
      const last = store.bubbles[store.bubbles.length - 1];
      if (last && last.role === "assistant" && !last.error) {
        void voice.speak(last.text);
      }
      voiceTurn.value = false;
    }
  },
);

watch(
  () =>
    store.bubbles.map((b) => `${b.id}:${b.pending}:${b.text.length}`).join("|"),
  async () => {
    await nextTick();
    const el = scrollEl.value;
    if (el) el.scrollTop = el.scrollHeight;
  },
);
</script>

<style scoped>
.copilot-panel {
  display: flex;
  justify-content: center;
  height: 100%;
}
.drop-overlay {
  position: absolute;
  inset: 8px;
  z-index: 2;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  border: 2px dashed rgb(var(--v-theme-primary));
  border-radius: 12px;
  background: rgb(var(--v-theme-surface) / 0.92);
  pointer-events: none;
}
.copilot-col {
  position: relative;
  display: flex;
  flex-direction: column;
  width: 100%;
  max-width: 880px;
  height: 100%;
  min-height: 0;
}
.copilot-transcript {
  flex: 1 1 auto;
  overflow-y: auto;
  padding: 20px 16px;
}
.empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  margin-top: 6vh;
}
.suggestions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  max-width: 560px;
}
.copilot-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 16px;
}
.attach-error {
  padding: 0 16px 4px;
}
</style>
