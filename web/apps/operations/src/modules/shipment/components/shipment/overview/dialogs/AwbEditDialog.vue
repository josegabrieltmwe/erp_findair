<template>
  <AppDialog
    :open="modelValue"
    :title="t('shipment.awb.edit_dialog_title')"
    icon="mdi-pencil-outline"
    size="confirm"
    @close="emit('update:modelValue', false)"
  >
    <!-- AWB_id_forn ties the current AWB to a real courier booking (legacy
         invariant: must equal id_fornitore). Overwriting the text here never
         cancels that booking or clears AWB_id_forn — only Reset AWB and
         Cancel at courier do — so a manual edit on a booked shipment can
         desync the ERP from the carrier. Warn instead of silently allowing it. -->
    <v-alert
      v-if="courierLabel"
      type="warning"
      variant="tonal"
      density="compact"
      class="mb-3"
    >
      {{ t("shipment.awb.edit_dialog_warning", { courier: courierLabel }) }}
    </v-alert>
    <v-text-field
      v-model="value"
      :label="t('shipment.awb.edit_dialog_label')"
      :hint="t('shipment.awb.edit_dialog_hint')"
      persistent-hint
      density="compact"
      variant="outlined"
      autofocus
      @keydown.enter="submit"
    />
    <template #actions>
      <v-spacer />
      <v-btn variant="text" @click="emit('update:modelValue', false)">{{
        t("common.cancel")
      }}</v-btn>
      <v-btn
        variant="flat"
        color="primary"
        :loading="saving"
        :disabled="!canSave"
        @click="submit"
      >
        {{ t("shipment.awb.edit_confirm") }}
      </v-btn>
    </template>
  </AppDialog>
</template>

<script setup lang="ts">
/**
 * Manual AWB entry/correction. Unlike AwbResetDialog (dedicated
 * /reset_shipment_awb endpoint), this goes through the generic
 * store.update({AWB_forn}) path — the parent owns the actual save and
 * `saving` state, this dialog only collects and validates the value.
 */
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import AppDialog from "@shared/ui/AppDialog.vue";

const props = defineProps<{
  modelValue: boolean;
  awb: string;
  courierLabel?: string | null;
  saving?: boolean;
}>();

const emit = defineEmits<{
  "update:modelValue": [value: boolean];
  save: [value: string];
}>();

const { t } = useI18n();
const value = ref(props.awb);

// Re-seed from the current AWB each time the dialog opens, so a cancelled
// edit doesn't linger into the next open.
watch(
  () => props.modelValue,
  (open) => {
    if (open) value.value = props.awb;
  },
);

const canSave = computed(() => {
  const trimmed = value.value.trim();
  return trimmed !== "" && trimmed !== props.awb;
});

function submit(): void {
  if (!canSave.value) return;
  emit("save", value.value.trim());
}
</script>
