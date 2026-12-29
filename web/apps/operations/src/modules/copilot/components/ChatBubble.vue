<template>
  <div class="bubble-row" :class="bubble.role">
    <v-avatar
      v-if="bubble.role === 'assistant'"
      size="32"
      color="primary"
      class="bubble-avatar"
    >
      <v-icon icon="mdi-robot-happy-outline" size="18" color="on-primary" />
    </v-avatar>

    <div
      class="bubble"
      :class="[bubble.role, { error: bubble.error, wide: bubble.views?.length }]"
    >
      <div v-if="bubble.pending" class="pending">
        <v-progress-circular
          indeterminate
          size="16"
          width="2"
          color="primary"
        />
        <span class="ml-2 text-medium-emphasis">{{
          t(bubble.pendingLabelKey ?? "copilot.chat.thinking")
        }}</span>
      </div>

      <template v-else>
        <div
          v-for="(file, i) in bubble.attachments ?? []"
          :key="`${file.filename}-${i}`"
          class="attachment-chip"
        >
          <v-icon icon="mdi-paperclip" size="14" class="mr-1" />
          <span>{{ file.filename }}</span>
        </div>

        <!-- Plain text only (textContent): no raw HTML, no markdown, no auto-links. -->
        <div
          v-if="bubble.errorKey"
          class="bubble-text"
          v-text="t(bubble.errorKey)"
        />
        <div v-else-if="bubble.text" class="bubble-text" v-text="bubble.text" />

        <DataTableView
          v-for="(view, i) in bubble.views ?? []"
          :key="`view-${i}`"
          :view="view"
        />

        <div v-if="bubble.files?.length" class="files">
          <v-btn
            v-for="file in bubble.files"
            :key="file.url"
            :href="file.url"
            target="_blank"
            rel="noopener"
            size="small"
            variant="tonal"
            color="primary"
            prepend-icon="mdi-download"
          >
            {{ t(`copilot.files.${file.doc}`, { id: file.id }) }}
          </v-btn>
        </div>

        <BatchResults
          v-if="bubble.batch?.length"
          :items="bubble.batch"
          @prepare="(index: number) => emit('prepare', bubble.id, index)"
        />

        <ProposalCard
          v-if="bubble.proposal"
          :bubble-id="bubble.id"
          :view="bubble.proposal"
        />

        <div v-if="bubble.toolsUsed?.length" class="tools">
          <v-icon icon="mdi-tools" size="12" class="mr-1" />
          {{ t("copilot.chat.tools_used", { tools: toolNames }) }}
        </div>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import DataTableView from "./DataTableView.vue";
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import type { ChatBubble } from "../types";
import { toolLabelKeys } from "../services/toolLabels";
import BatchResults from "./BatchResults.vue";
import ProposalCard from "./ProposalCard.vue";

const props = defineProps<{ bubble: ChatBubble }>();
const emit = defineEmits<{
  (e: "prepare", bubbleId: number, index: number): void;
}>();
const { t } = useI18n();

const toolNames = computed(() =>
  toolLabelKeys(props.bubble.toolsUsed ?? [])
    .map((key) => t(key))
    .join(", "),
);
</script>

<style scoped>
.bubble-row {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin-bottom: 14px;
}
.bubble-row.user {
  justify-content: flex-end;
}
.bubble-avatar {
  flex: 0 0 auto;
  margin-top: 2px;
}
.bubble {
  max-width: 78%;
  padding: 10px 14px;
  border-radius: 14px;
  line-height: 1.5;
  white-space: pre-wrap;
  word-break: break-word;
}
.bubble.user {
  background: rgb(var(--v-theme-primary));
  color: rgb(var(--v-theme-on-primary));
  border-bottom-right-radius: 4px;
}
.bubble.assistant {
  background: rgb(var(--v-theme-surface-variant));
  color: rgb(var(--v-theme-on-surface));
  border: 1px solid rgb(var(--v-theme-on-surface-variant) / 0.15);
  border-bottom-left-radius: 4px;
}
.bubble.error {
  background: rgb(var(--v-theme-error) / 0.1);
  border-color: rgb(var(--v-theme-error) / 0.4);
}
.pending {
  display: flex;
  align-items: center;
}
.attachment-chip {
  display: flex;
  align-items: center;
  font-size: 12px;
  opacity: 0.85;
  margin-bottom: 4px;
}
.files {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 8px;
}
.tools {
  margin-top: 8px;
  font-size: 11px;
  opacity: 0.65;
}
.bubble.wide {
  flex: 1 1 auto;
  max-width: 100%;
  min-width: 0;
}
</style>
