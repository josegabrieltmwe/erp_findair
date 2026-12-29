<script setup lang="ts">
/**
 * Editar la cabecera de una factura emitida: fecha, descripción y notas. Paridad con `fatt_f_form.php` del legado.
 * La fecha se comprueba contra el servidor (año fiscal y orden cronológico de la serie) antes de guardar; el API la
 * vuelve a comprobar al escribir.
 */
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { localizedErrorText } from "@shared/utils/apiError";
import { invoiceService } from "../../services/invoice.service";
import {
  buildHeaderPatch,
  isValidYmd,
  sameFiscalYear,
  type HeaderDraft,
} from "../../services/invoiceEdit.logic";

const props = defineProps<{
  modelValue: boolean;
  invoiceId: number;
  original: HeaderDraft;
  saving: boolean;
}>();
const emit = defineEmits<{
  (e: "update:modelValue", v: boolean): void;
  (e: "save", patch: Partial<HeaderDraft>): void;
}>();

const { t, te } = useI18n();
const draft = ref<HeaderDraft>({ ...props.original });
const checking = ref(false);
const error = ref<string | null>(null);

watch(
  () => props.modelValue,
  (open) => {
    if (open) {
      draft.value = { ...props.original };
      error.value = null;
    }
  },
);

const patch = computed(() => buildHeaderPatch(props.original, draft.value));
const dateChanged = computed(() => "data_fattura" in patch.value);

async function submit(): Promise<void> {
  error.value = null;
  if (!Object.keys(patch.value).length) {
    emit("update:modelValue", false);
    return;
  }
  if (dateChanged.value) {
    const d = draft.value.data_fattura;
    if (!isValidYmd(d)) {
      error.value = t("invoicing.edit.err.date_invalid");
      return;
    }
    if (!sameFiscalYear(props.original.data_fattura, d)) {
      error.value = t("invoicing.edit.err.fiscal_year");
      return;
    }
    checking.value = true;
    try {
      const res = await invoiceService.validateDate(props.invoiceId, d);
      if (!res.valid) {
        error.value = res.message || t("invoicing.edit.err.date_order");
        return;
      }
    } catch (e) {
      error.value = localizedErrorText(e, { t, te });
      return;
    } finally {
      checking.value = false;
    }
  }
  emit("save", patch.value);
}
</script>

<template>
  <v-dialog
    :model-value="modelValue"
    max-width="560"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <v-card>
      <v-card-title class="text-subtitle-1">{{
        t("invoicing.edit.header.title")
      }}</v-card-title>
      <v-card-text>
        <v-text-field
          v-model="draft.data_fattura"
          type="date"
          :label="t('invoicing.invoice.date')"
          :hint="t('invoicing.edit.header.date_hint')"
          persistent-hint
          density="comfortable"
          variant="outlined"
          class="mb-3"
        />
        <v-text-field
          v-model="draft.descriz"
          :label="t('invoicing.edit.header.descriz')"
          density="comfortable"
          variant="outlined"
          hide-details
          class="mb-3"
        />
        <v-textarea
          v-model="draft.note"
          :label="t('invoicing.edit.header.note')"
          rows="3"
          auto-grow
          density="comfortable"
          variant="outlined"
          hide-details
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
          color="primary"
          :loading="saving || checking"
          :disabled="!Object.keys(patch).length"
          @click="submit"
        >
          {{ t("invoicing.edit.save") }}
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>
