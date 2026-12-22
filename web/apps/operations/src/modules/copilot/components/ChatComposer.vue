<template>
  <div class="composer-wrap">
    <div v-if="attachments.length" class="attachment-list">
      <div
        v-for="(item, index) in attachments"
        :key="`${item.filename}-${index}`"
        class="attachment-preview"
      >
        <v-icon icon="mdi-paperclip" size="16" class="mr-1" />
        <span class="filename">{{ item.filename }}</span>
        <v-btn
          icon="mdi-close"
          size="small"
          variant="text"
          :aria-label="`${t('copilot.chat.remove_attachment')}: ${item.filename}`"
          @click="emit('remove-attachment', index)"
        />
      </div>
      <div class="text-caption text-medium-emphasis attachment-limits">
        {{
          t("copilot.chat.attachments_limits", {
            count: attachments.length,
            max: maxAttachments,
            mb: maxTotalMb,
          })
        }}
      </div>
      <fieldset v-if="attachments.length > 1" class="grouping">
        <legend class="text-body-2 font-weight-medium">
          {{ t("copilot.chat.grouping_title") }}
        </legend>
        <label class="grouping-option">
          <input
            type="radio"
            name="copilot-grouping"
            value="single"
            :checked="grouping === 'single'"
            :disabled="disabled"
            @change="emit('update:grouping', 'single')"
          />
          <span>
            <strong>{{ t("copilot.chat.grouping_single") }}</strong>
            <span class="text-caption text-medium-emphasis d-block">{{
              t("copilot.chat.grouping_single_hint")
            }}</span>
          </span>
        </label>
        <label class="grouping-option">
          <input
            type="radio"
            name="copilot-grouping"
            value="per_file"
            :checked="grouping === 'per_file'"
            :disabled="disabled"
            @change="emit('update:grouping', 'per_file')"
          />
          <span>
            <strong>{{ t("copilot.chat.grouping_per_file") }}</strong>
            <span class="text-caption text-medium-emphasis d-block">{{
              t("copilot.chat.grouping_per_file_hint")
            }}</span>
          </span>
        </label>
      </fieldset>
    </div>

    <div
      v-else-if="showLongTextHint"
      class="text-caption text-medium-emphasis long-text-hint"
    >
      {{ t("copilot.chat.long_text_hint") }}
    </div>

    <div class="composer">
      <input
        ref="fileInput"
        type="file"
        class="hidden-file-input"
        :accept="ACCEPTED_FILE_EXTENSIONS"
        multiple
        @change="onFilePicked"
      />
      <v-btn
        icon="mdi-paperclip"
        color="secondary"
        size="large"
        variant="tonal"
        :disabled="disabled"
        :aria-label="t('copilot.chat.attach')"
        @click="fileInput?.click()"
      />
      <v-textarea
        v-model="draft"
        :placeholder="t('copilot.chat.placeholder')"
        rows="1"
        auto-grow
        max-rows="6"
        hide-details
        density="comfortable"
        :disabled="disabled"
        @keydown.enter.exact.prevent="submit"
        @paste="onPaste"
      />
      <v-btn
        v-if="voiceSupported"
        :icon="listening ? 'mdi-microphone' : 'mdi-microphone-outline'"
        :color="listening ? 'error' : 'secondary'"
        size="large"
        variant="tonal"
        :disabled="disabled"
        :aria-label="'voice'"
        @click="emit('mic')"
      />
      <v-btn
        icon="mdi-send"
        color="primary"
        size="large"
        :disabled="
          disabled || (draft.trim() === '' && attachments.length === 0)
        "
        :aria-label="t('copilot.chat.send')"
        @click="submit"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import {
  MAX_ATTACHMENTS,
  MAX_TOTAL_ATTACHMENT_BYTES,
} from "../stores/chat.store";

/** Igual que ACCEPTED_ATTACHMENT_MIME_TYPES del store (chat.store.ts): solo pista visual del selector de fichero,
 * la validación real (tamaño y tipo) la hace attachFile(). */
const ACCEPTED_FILE_EXTENSIONS =
  ".pdf,.png,.jpg,.jpeg,.gif,.webp,.doc,.docx,.xls,.xlsx,.odt,.ods,.odp,.csv,.xml,.txt";

const props = withDefaults(
  defineProps<{
    disabled?: boolean;
    voiceSupported?: boolean;
    listening?: boolean;
    attachments?: Array<{ filename: string; mimeType: string }>;
    grouping?: "single" | "per_file";
  }>(),
  { attachments: () => [], grouping: "single" },
);
const emit = defineEmits<{
  (e: "send", value: string): void;
  (e: "mic"): void;
  (e: "attach", files: File[]): void;
  (e: "remove-attachment", index: number): void;
  (e: "update:grouping", value: "single" | "per_file"): void;
}>();
const maxAttachments = MAX_ATTACHMENTS;
const maxTotalMb = MAX_TOTAL_ATTACHMENT_BYTES / (1024 * 1024);
const { t } = useI18n();

const draft = ref("");
const fileInput = ref<HTMLInputElement | null>(null);

// C1 (docs/plan-extraccion-ia-erp.md): aviso suave de que un texto largo pegado también puede prepararse como
// expedición, sin forzar al staff a adjuntar nada — el Copilot ya sabe leer un párrafo largo en un mensaje normal.
const showLongTextHint = computed(() => draft.value.trim().length > 500);

function submit(): void {
  const text = draft.value.trim();
  if ((text === "" && props.attachments.length === 0) || props.disabled) return;
  emit("send", text);
  draft.value = "";
}

function onFilePicked(event: Event): void {
  const input = event.target as HTMLInputElement;
  const files = Array.from(input.files ?? []);
  if (files.length) emit("attach", files);
  input.value = "";
}

/** Una imagen pegada del portapapeles se trata como adjunto, no como texto (evita volcar basura en el textarea). */
function onPaste(event: ClipboardEvent): void {
  const images = Array.from(event.clipboardData?.files ?? []).filter((f) =>
    f.type.startsWith("image/"),
  );
  if (images.length === 0) return;
  event.preventDefault();
  emit("attach", images);
}
</script>

<style scoped>
.composer-wrap {
  border-top: 1px solid rgb(var(--v-theme-on-surface-variant) / 0.15);
  background: rgb(var(--v-theme-surface));
}
.composer {
  display: flex;
  align-items: flex-end;
  gap: 8px;
  padding: 12px 16px;
}
.composer :deep(.v-textarea) {
  flex: 1 1 auto;
}
.hidden-file-input {
  display: none;
}
.attachment-preview {
  display: flex;
  align-items: center;
  padding: 6px 16px 0;
  font-size: 13px;
}
.attachment-preview .filename {
  flex: 1 1 auto;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.attachment-list {
  padding: 4px 0 0;
}
.attachment-limits {
  padding: 0 16px;
}
.grouping {
  margin: 8px 16px 0;
  padding: 8px 12px;
  border: 1px solid rgb(var(--v-theme-on-surface-variant) / 0.25);
  border-radius: 8px;
}
.grouping-option {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  min-height: 44px;
  padding: 6px 0;
  cursor: pointer;
}
.grouping-option input {
  margin-top: 4px;
}
.long-text-hint {
  padding: 4px 16px 0;
}
</style>
