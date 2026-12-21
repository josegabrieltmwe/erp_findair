<template>
  <div class="batch">
    <div class="batch-title text-body-2 font-weight-medium">
      {{ t("copilot.batch.title", { count: items.length }) }}
    </div>
    <div v-for="card in cards" :key="card.item.index" class="batch-card">
      <div class="batch-head">
        <v-icon icon="mdi-file-document-outline" size="16" class="mr-1" />
        <span class="batch-file">{{ card.item.filename }}</span>
      </div>

      <div v-if="!card.info" class="text-caption text-error">
        {{ t("copilot.batch.failed") }}
        <span v-if="card.item.error">· {{ card.item.error }}</span>
      </div>

      <template v-else>
        <div class="batch-route">
          <span :class="{ 'text-warning': card.info.missingOrigin }">{{
            card.info.origin || t("copilot.batch.origin_missing")
          }}</span>
          <v-icon icon="mdi-arrow-right" size="14" class="mx-1" />
          <span :class="{ 'text-warning': card.info.missingDestination }">{{
            card.info.destination || t("copilot.batch.destination_missing")
          }}</span>
        </div>
        <div class="text-caption text-medium-emphasis">
          <span v-if="card.info.pieces">{{
            t("copilot.batch.pieces", { count: card.info.pieces })
          }}</span>
          <span v-if="card.info.pieces && card.info.weightKg"> · </span>
          <span v-if="card.info.weightKg">{{
            t("copilot.batch.weight", { kg: card.weightText })
          }}</span>
        </div>
        <div
          v-for="(w, i) in card.info.warnings.slice(0, 2)"
          :key="i"
          class="text-caption text-medium-emphasis"
        >
          {{ w }}
        </div>
        <v-btn
          size="small"
          variant="tonal"
          color="primary"
          class="mt-2"
          :disabled="card.item.prepared || store.sending"
          @click="emit('prepare', card.item.index)"
        >
          {{
            card.item.prepared
              ? t("copilot.batch.prepared")
              : t("copilot.batch.prepare")
          }}
        </v-btn>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { useChatStore } from "../stores/chat.store";
import { describeBatchItem } from "../services/batchSummary";
import type { BatchItem } from "../types";

const props = defineProps<{ items: BatchItem[] }>();
const emit = defineEmits<{ (e: "prepare", index: number): void }>();
const { t, locale } = useI18n();
const store = useChatStore();

const cards = computed(() =>
  props.items.map((item) => {
    const info = item.result ? describeBatchItem(item.result) : null;
    return {
      item,
      info,
      weightText: info?.weightKg
        ? new Intl.NumberFormat(locale.value, {
            maximumFractionDigits: 2,
          }).format(info.weightKg)
        : "",
    };
  }),
);
</script>

<style scoped>
.batch {
  white-space: normal;
}
.batch-title {
  margin-bottom: 8px;
}
.batch-card {
  padding: 8px 10px;
  margin-bottom: 8px;
  border: 1px solid rgb(var(--v-theme-on-surface-variant) / 0.25);
  border-radius: 8px;
  background: rgb(var(--v-theme-surface));
}
.batch-head {
  display: flex;
  align-items: center;
  font-size: 13px;
  margin-bottom: 4px;
}
.batch-file {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.batch-route {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
}
</style>
