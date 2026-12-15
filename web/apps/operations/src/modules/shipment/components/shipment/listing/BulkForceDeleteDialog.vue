<template>
  <AppDialog
    :open="modelValue"
    :title="t('listing.bulk.force_delete_title')"
    icon="mdi-delete-alert-outline"
    size="sm"
    @close="emit('update:modelValue', false)"
  >
    <v-alert type="warning" variant="tonal" density="compact" class="mb-3">
      {{ t("listing.bulk.force_delete_warning", { count }) }}
    </v-alert>

    <v-text-field
      v-model="reason"
      :label="t('listing.bulk.force_delete_reason')"
      :hint="t('listing.bulk.force_delete_reason_hint')"
      persistent-hint
      maxlength="200"
      counter
      density="compact"
      variant="outlined"
      autofocus
      @keyup.enter="submit"
    />

    <template #actions>
      <v-spacer />
      <v-btn variant="text" @click="emit('update:modelValue', false)">{{
        t("common.cancel")
      }}</v-btn>
      <v-btn
        variant="flat"
        color="error"
        :disabled="!reason.trim()"
        @click="submit"
      >
        {{ t("common.next") }}
      </v-btn>
    </template>
  </AppDialog>
</template>

<script setup lang="ts">
/**
 * Paso 1 del borrado forzado (solo personal TMWE): recoge el motivo obligatorio antes de que useBulkRun muestre
 * su confirmacion con el recuento. No llama al API: solo emite `pick`. El borrado sigue siendo logico.
 */
import { ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import AppDialog from "@shared/ui/AppDialog.vue";

const props = defineProps<{
  modelValue: boolean;
  count: number;
}>();

const emit = defineEmits<{
  "update:modelValue": [value: boolean];
  pick: [reason: string];
}>();

const { t } = useI18n();
const reason = ref("");

watch(
  () => props.modelValue,
  (open) => {
    if (open) reason.value = "";
  },
);

function submit(): void {
  const r = reason.value.trim();
  if (r) emit("pick", r);
}
</script>
