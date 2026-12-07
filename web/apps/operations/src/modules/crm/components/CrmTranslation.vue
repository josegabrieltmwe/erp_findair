<script setup lang="ts">
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";

import type { MessageTranslation } from "../../communication/types";

const props = defineProps<{
  translation?: MessageTranslation;
  label?: string;
}>();
const emit = defineEmits<{ translate: [] }>();
const { t } = useI18n();

const visible = ref(true);
const ready = computed(() => props.translation?.status === "ready");
</script>

<template>
  <div class="crm-translation">
    <div v-if="ready && visible" class="crm-translation__text text-body-2">
      {{ translation?.text }}
    </div>
    <button
      v-if="ready"
      type="button"
      class="crm-translation__action"
      @click="visible = !visible"
    >
      {{
        visible
          ? t("communication.thread.show_original")
          : t("communication.thread.show_translation")
      }}
    </button>
    <span
      v-else-if="translation?.status === 'pending'"
      class="text-caption text-medium-emphasis"
    >
      {{ t("communication.thread.translating") }}
    </span>
    <button
      v-else-if="translation?.status !== 'skipped'"
      type="button"
      class="crm-translation__action"
      @click="emit('translate')"
    >
      {{ label ?? t("communication.thread.translate") }}
    </button>
  </div>
</template>

<style scoped>
.crm-translation__text {
  padding: 4px;
  margin-top: 4px;
  border-top: 1px dashed rgba(var(--v-theme-on-surface), 0.3);
  font-style: italic;
  white-space: pre-wrap;
}
.crm-translation__action {
  font-size: 11px;
  font-weight: 700;
  text-decoration: underline;
  opacity: 0.8;
  padding: 0 4px;
}
</style>
