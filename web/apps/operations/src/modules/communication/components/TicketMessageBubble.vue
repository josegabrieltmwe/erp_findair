<template>
  <div class="bubble-row" :class="message.from">
    <div class="bubble" :class="message.from">
      <div v-if="!message.sender.is_me" class="bubble-sender">
        {{ message.sender.name }}
      </div>
      <div class="bubble-text">{{ message.body }}</div>
      <div v-if="ready && visible" class="bubble-translation">
        {{ message.translation?.text }}
      </div>
      <button
        v-if="ready"
        type="button"
        class="bubble-action"
        @click="visible = !visible"
      >
        {{
          visible
            ? t("communication.thread.show_original")
            : t("communication.thread.show_translation")
        }}
      </button>
      <div
        v-else-if="message.translation?.status === 'pending'"
        class="bubble-pending"
      >
        {{ t("communication.thread.translating") }}
      </div>
      <button
        v-else-if="
          !message.sender.is_me && message.translation?.status !== 'skipped'
        "
        type="button"
        class="bubble-action"
        @click="emit('translate')"
      >
        {{ t("communication.thread.translate") }}
      </button>
      <div class="bubble-time">{{ fmtTime(message.sent_at) }}</div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";

import type { CommMessage } from "../types";

const props = defineProps<{ message: CommMessage }>();
const emit = defineEmits<{ translate: [] }>();
const { t } = useI18n();

const visible = ref(true);
const ready = computed(() => props.message.translation?.status === "ready");

function fmtTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString(undefined, {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}
</script>

<style scoped>
.bubble-row {
  display: flex;
  margin-bottom: 10px;
}
.bubble-row.mine {
  justify-content: flex-end;
}
.bubble {
  max-width: 78%;
  padding: 8px 12px;
  border-radius: 12px;
  line-height: 1.45;
  white-space: pre-wrap;
  word-break: break-word;
}
.bubble.mine {
  background: rgb(var(--v-theme-primary));
  color: rgb(var(--v-theme-on-primary));
  border-bottom-right-radius: 4px;
}
.bubble.others {
  background: rgb(var(--v-theme-surface-variant));
  color: rgb(var(--v-theme-on-surface));
  border: 1px solid rgb(var(--v-theme-on-surface-variant) / 0.15);
  border-bottom-left-radius: 4px;
}
.bubble-sender {
  font-size: 11px;
  font-weight: 600;
  opacity: 0.75;
  margin-bottom: 2px;
}
.bubble-translation {
  margin-top: 6px;
  padding-top: 6px;
  border-top: 1px dashed currentColor;
  font-style: italic;
  opacity: 0.9;
}
.bubble-action {
  display: block;
  margin-top: 4px;
  font-size: 11px;
  font-weight: 700;
  text-decoration: underline;
  opacity: 0.8;
}
.bubble-pending {
  margin-top: 4px;
  font-size: 11px;
  opacity: 0.7;
}
.bubble-time {
  font-size: 10px;
  opacity: 0.6;
  margin-top: 4px;
  text-align: right;
}
</style>
