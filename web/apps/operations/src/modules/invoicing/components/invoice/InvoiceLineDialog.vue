<script setup lang="ts">
/**
 * Alta / edición de una línea de cargo (M/C) de una factura emitida. El IVA de la línea se calcula con neto × tarifa
 * mientras el usuario no lo toque a mano (el API solo suma las líneas; no lo recalcula). Los totales se recalculan al
 * guardar (lo hace el store).
 */
import { computed, reactive, watch } from "vue";
import { useI18n } from "vue-i18n";
import type {
  InvoiceLine,
  InvoiceLinePatch,
} from "../../services/invoice.service";
import {
  buildLinePatch,
  draftFromLine,
  emptyLineDraft,
  nextVat,
  validateLineDraft,
  type LineDraft,
} from "../../services/invoiceEdit.logic";

const props = defineProps<{
  modelValue: boolean;
  /** Línea a editar; null = línea nueva. */
  line: InvoiceLine | null;
  saving: boolean;
}>();
const emit = defineEmits<{
  (e: "update:modelValue", v: boolean): void;
  (e: "save", patch: InvoiceLinePatch): void;
}>();

const { t } = useI18n();
const draft = reactive<LineDraft>(emptyLineDraft());
const touched = reactive({ submit: false });

watch(
  () => props.modelValue,
  (open) => {
    if (!open) return;
    Object.assign(
      draft,
      props.line ? draftFromLine(props.line) : emptyLineDraft(),
    );
    touched.submit = false;
  },
);

// El IVA sigue a neto y tarifa mientras nadie lo haya fijado a mano.
watch([() => draft.importo_netto, () => draft.aliquota_iva], () => {
  draft.importo_iva = nextVat(draft);
});
function onVatEdited(): void {
  draft.ivaManual = true;
}

const errors = computed(() => validateLineDraft(draft));
const hasErrors = computed(() => Object.keys(errors.value).length > 0);
function errText(key: keyof typeof errors.value): string | undefined {
  const e = touched.submit ? errors.value[key] : undefined;
  return e ? t(`invoicing.edit.err.${e}`) : undefined;
}

function submit(): void {
  touched.submit = true;
  if (hasErrors.value) return;
  emit("save", buildLinePatch(draft));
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
        line ? t("invoicing.edit.line.edit") : t("invoicing.edit.line.add")
      }}</v-card-title>
      <v-card-text>
        <v-textarea
          v-model="draft.descriz"
          :label="t('invoicing.edit.line.descriz')"
          :error-messages="errText('descriz')"
          rows="2"
          auto-grow
          density="comfortable"
          variant="outlined"
          class="mb-2"
        />
        <v-text-field
          v-model="draft.descrizEN"
          :label="t('invoicing.edit.line.descriz_en')"
          density="comfortable"
          variant="outlined"
          hide-details
          class="mb-3"
        />
        <v-row dense>
          <v-col cols="12" sm="4">
            <v-text-field
              v-model="draft.importo_netto"
              :label="t('invoicing.invoice.net')"
              :error-messages="errText('importo_netto')"
              inputmode="decimal"
              density="comfortable"
              variant="outlined"
            />
          </v-col>
          <v-col cols="12" sm="4">
            <v-text-field
              v-model="draft.aliquota_iva"
              :label="t('invoicing.invoice.vat_rate')"
              :error-messages="errText('aliquota_iva')"
              suffix="%"
              inputmode="decimal"
              density="comfortable"
              variant="outlined"
            />
          </v-col>
          <v-col cols="12" sm="4">
            <v-text-field
              v-model="draft.importo_iva"
              :label="t('invoicing.invoice.vat')"
              :error-messages="errText('importo_iva')"
              inputmode="decimal"
              density="comfortable"
              variant="outlined"
              @update:model-value="onVatEdited"
            />
          </v-col>
        </v-row>
        <v-text-field
          v-model="draft.cod_iva"
          :label="t('invoicing.invoice.vat_code')"
          density="comfortable"
          variant="outlined"
          hide-details
        />
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn variant="text" @click="emit('update:modelValue', false)">{{
          t("invoicing.edit.cancel")
        }}</v-btn>
        <v-btn color="primary" :loading="saving" @click="submit">
          {{ t("invoicing.edit.save") }}
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>
