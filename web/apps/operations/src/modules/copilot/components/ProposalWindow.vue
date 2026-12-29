<template>
  <!-- Por encima del panel del copiloto (z-index 2600). -->
  <v-dialog
    :model-value="modelValue"
    max-width="640"
    :z-index="2700"
    @update:model-value="(v: boolean) => emit('update:modelValue', v)"
  >
    <v-card data-testid="proposal-window">
      <v-card-title class="text-subtitle-1">
        {{ t(`copilot.proposal.actions.${proposal.action}`) }}
      </v-card-title>
      <v-tabs v-model="tab" density="compact">
        <v-tab v-if="proposal.changes?.length" value="changes">{{ t("copilot.proposal.window.changes") }}</v-tab>
        <v-tab value="data">{{ t("copilot.proposal.window.data") }}</v-tab>
      </v-tabs>
      <v-card-text>
        <table v-if="tab === 'changes'">
          <thead>
            <tr>
              <th>{{ t("copilot.proposal.window.field") }}</th>
              <th>{{ t("copilot.proposal.window.before") }}</th>
              <th>{{ t("copilot.proposal.window.after") }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="change in proposal.changes" :key="change.field">
              <td>{{ t(`copilot.proposal.fields.change_${change.field}`) }}</td>
              <td>{{ change.before ?? "—" }}</td>
              <td>{{ change.after }}</td>
            </tr>
          </tbody>
        </table>
        <template v-else>
          <div class="text-caption text-medium-emphasis mb-2">
            {{ t("copilot.proposal.window.endpoint") }}: <code>{{ proposal.ruta }}</code>
          </div>
          <!-- Exactamente lo que se enviará: el payload firmado. -->
          <pre>{{ JSON.stringify(proposal.payload, null, 2) }}</pre>
        </template>
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn variant="text" @click="emit('update:modelValue', false)">
          {{ t("copilot.dock.close") }}
        </v-btn>
        <v-btn
          v-if="canConfirm"
          color="primary"
          variant="flat"
          data-testid="proposal-window-confirm"
          @click="emit('confirm')"
        >
          {{ t("copilot.proposal.confirm") }}
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup lang="ts">
import { ref } from "vue";
import { useI18n } from "vue-i18n";
import type { CopilotProposal } from "../types";

const props = defineProps<{
  modelValue: boolean;
  proposal: CopilotProposal;
  canConfirm: boolean;
}>();
const emit = defineEmits<{ "update:modelValue": [boolean]; confirm: [] }>();
const { t } = useI18n();
const tab = ref(props.proposal.changes?.length ? "changes" : "data");
</script>

<style scoped>
table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}
th,
td {
  padding: 4px 8px;
  text-align: left;
  vertical-align: top;
  word-break: break-word;
  border-bottom: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
}
pre {
  font-size: 12px;
  white-space: pre-wrap;
  word-break: break-word;
}
</style>
