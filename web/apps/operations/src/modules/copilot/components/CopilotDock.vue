<template>
  <!--
    Panel flotante del copiloto, por encima de los diálogos. `focusin` y `keydown` no salen de él: así la
    trampa de foco de un diálogo abierto no roba lo que se está escribiendo aquí.
  -->
  <aside
    v-if="opened"
    v-show="copilotMode !== 'closed'"
    class="copilot-dock"
    :class="{ 'copilot-dock--expanded': copilotMode === 'expanded' }"
    :style="{ '--dock-width': `${width}px` }"
    :aria-label="t('copilot.app.title')"
    @focusin.stop
    @keydown.stop="onKeydownInside"
  >
    <div
      class="copilot-dock__resize"
      :title="t('copilot.dock.resize')"
      @pointerdown.prevent="startResize"
    />
    <header class="copilot-dock__head">
      <v-icon icon="mdi-robot-outline" size="20" color="primary" />
      <span class="copilot-dock__title">{{ t("copilot.app.title") }}</span>
      <v-spacer />
      <v-btn
        :icon="copilotMode === 'expanded' ? 'mdi-arrow-collapse' : 'mdi-arrow-expand'"
        variant="text"
        size="small"
        class="copilot-dock__expand"
        :aria-label="t(copilotMode === 'expanded' ? 'copilot.dock.reduce' : 'copilot.dock.expand')"
        @click="copilotMode = copilotMode === 'expanded' ? 'panel' : 'expanded'"
      />
      <v-btn
        icon="mdi-close"
        variant="text"
        size="small"
        :aria-label="t('copilot.dock.close')"
        @click="copilotMode = 'closed'"
      />
    </header>
    <div v-if="sendContext" class="copilot-dock__context">
      <v-chip
        size="small"
        variant="tonal"
        closable
        :close-label="t('copilot.dock.drop_context')"
        @click:close="sendContext = false"
      >
        {{ contextLabel }}
      </v-chip>
    </div>
    <CopilotPanel class="copilot-dock__body" :send-context="sendContext" />
  </aside>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute } from "vue-router";
import {
  copilotAvailable,
  copilotDialog,
  copilotMode,
  copilotPending,
  copilotSelection,
  toggleCopilot,
} from "@shared/platform/copilotDock";
import { useChatStore } from "../stores/chat.store";
import { remainingSeconds } from "../services/proposal";
import CopilotPanel from "./CopilotPanel.vue";

const WIDTH_KEY = "tmwe.copilotWidth";
const MIN_WIDTH = 340;

const { t } = useI18n();
const route = useRoute();
const store = useChatStore();

// Se monta al abrirlo la primera vez y luego solo se oculta: conserva borrador, scroll y la voz.
const opened = ref(copilotMode.value !== "closed");
watch(copilotMode, (mode) => {
  if (mode !== "closed") opened.value = true;
});

// En el móvil el panel taparía el diálogo que se acaba de pedir.
watch(copilotDialog, (request) => {
  if (request && window.innerWidth < 700) copilotMode.value = "closed";
});

const sendContext = ref(true);
watch(
  () => route.path,
  () => {
    sendContext.value = true;
    // En el móvil el panel tapa toda la pantalla: si el copiloto navega, hay que verla.
    if (window.innerWidth < 700) copilotMode.value = "closed";
  },
);
const contextLabel = computed(() => {
  const selection = copilotSelection.value;
  const label = t("copilot.dock.context", { route: route.path });
  return selection.route === route.name && selection.ids.length
    ? `${label} · ${t("copilot.dock.selected", { n: selection.ids.length })}`
    : label;
});

function storedWidth(): number {
  try {
    return Number(window.localStorage.getItem(WIDTH_KEY)) || 420;
  } catch {
    return 420;
  }
}
const width = ref(storedWidth());

function startResize(): void {
  const move = (e: PointerEvent) => {
    width.value = Math.min(
      window.innerWidth - 80,
      Math.max(MIN_WIDTH, window.innerWidth - e.clientX),
    );
  };
  const stop = () => {
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", stop);
    try {
      window.localStorage.setItem(WIDTH_KEY, String(width.value));
    } catch {
      // Sin almacenamiento: el ancho no se recuerda.
    }
  };
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", stop);
}

function isShortcut(e: KeyboardEvent): boolean {
  return (e.ctrlKey || e.metaKey) && e.key === ".";
}
function onShortcut(e: KeyboardEvent): void {
  if (!isShortcut(e)) return;
  e.preventDefault();
  toggleCopilot();
}
function onKeydownInside(e: KeyboardEvent): void {
  if (e.key === "Escape") copilotMode.value = "closed";
}

const now = ref(Date.now());
watch(
  [() => store.bubbles, now],
  () => {
    copilotPending.value = store.bubbles.filter(
      (b) =>
        b.proposal?.status === "pending" &&
        remainingSeconds(
          b.proposal.receivedAt,
          b.proposal.proposal.expires_in,
          Date.now(),
        ) > 0,
    ).length;
  },
  { deep: true, immediate: true },
);
let timer: ReturnType<typeof setInterval> | undefined;

onMounted(() => {
  copilotAvailable.value = true;
  // En captura: funciona también con el foco dentro de un diálogo o del propio panel.
  window.addEventListener("keydown", onShortcut, true);
  timer = setInterval(() => (now.value = Date.now()), 5000);
});
onBeforeUnmount(() => {
  copilotAvailable.value = false;
  window.removeEventListener("keydown", onShortcut, true);
  clearInterval(timer);
});
</script>

<style scoped>
.copilot-dock {
  position: fixed;
  top: 0;
  right: 0;
  bottom: 0;
  z-index: 2600;
  display: flex;
  flex-direction: column;
  width: min(var(--dock-width), 100vw);
  background: rgb(var(--v-theme-surface));
  border-left: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  box-shadow: -8px 0 24px rgba(0, 0, 0, 0.16);
  pointer-events: auto;
}
.copilot-dock--expanded {
  width: min(1100px, 92vw);
}
.copilot-dock__resize {
  position: absolute;
  top: 0;
  bottom: 0;
  left: -3px;
  width: 7px;
  cursor: col-resize;
}
.copilot-dock--expanded .copilot-dock__resize {
  display: none;
}
.copilot-dock__head {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 8px 6px 16px;
  border-bottom: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
}
.copilot-dock__title {
  font-weight: 600;
}
.copilot-dock__context {
  padding: 6px 12px 0;
}
.copilot-dock__body {
  flex: 1 1 auto;
  min-height: 0;
}
@media (max-width: 699px) {
  .copilot-dock,
  .copilot-dock--expanded {
    width: 100vw;
  }
  .copilot-dock__resize,
  .copilot-dock__expand {
    display: none;
  }
}
</style>
