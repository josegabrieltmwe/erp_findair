<script setup lang="ts">
/**
 * Fijar a mano el estado SDI de una factura (solo TMWE): para cuando la respuesta del SDI llega por otra vía (PEC, portal
 * del intermediario) y no por el flujo automático. El API exige motivo, valida la transición y deja la marca `MANUAL:` en
 * el registro de SDI.
 */
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import {
  MANUAL_SDI_STATES,
  type ManualSdiState,
} from "../../services/einvoice.service";

const props = defineProps<{
  modelValue: boolean;
  current: string;
  saving: boolean;
  error: string | null;
}>();
const emit = defineEmits<{
  (e: "update:modelValue", v: boolean): void;
  (e: "save", payload: { state: ManualSdiState; reason: string }): void;
}>();

const { t } = useI18n();
const state = ref<ManualSdiState | null>(null);
const reason = ref("");

watch(
  () => props.modelValue,
  (open) => {
    if (!open) return;
    state.value = null;
    reason.value = "";
  },
);

const options = computed(() =>
  MANUAL_SDI_STATES.filter((s) => s !== props.current).map((s) => ({
    value: s,
    title: t(`sdi.${s}`),
  })),
);
const canSave = computed(() => !!state.value && reason.value.trim().length > 0);

function submit(): void {
  if (!state.value || !canSave.value) return;
  emit("save", { state: state.value, reason: reason.value });
}
</script>

<template>
  <v-dialog
    :model-value="modelValue"
    max-width="520"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <v-card>
      <v-card-title class="text-subtitle-1">{{
        t("invoicing.sdi_override.title")
      }}</v-card-title>
      <v-card-text>
        <p class="text-body-2 mb-3">
          {{
            t("invoicing.sdi_override.hint", { current: t(`sdi.${current}`) })
          }}
        </p>
        <v-select
          v-model="state"
          :items="options"
          :label="t('invoicing.sdi_override.state')"
          density="comfortable"
          variant="outlined"
          class="mb-2"
        />
        <v-textarea
          v-model="reason"
          :label="t('invoicing.sdi_override.reason')"
          :hint="t('invoicing.sdi_override.reason_hint')"
          persistent-hint
          rows="2"
          auto-grow
          density="comfortable"
          variant="outlined"
        />
        <v-alert
          v-if="error"
          type="error"
          variant="tonal"
          density="compact"
          class="mt-3"
        >
          {{ error }}
        </v-alert>
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn variant="text" @click="emit('update:modelValue', false)">{{
          t("invoicing.edit.cancel")
        }}</v-btn>
        <v-btn
          color="warning"
          :loading="saving"
          :disabled="!canSave"
          @click="submit"
        >
          {{ t("invoicing.sdi_override.apply") }}
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>
