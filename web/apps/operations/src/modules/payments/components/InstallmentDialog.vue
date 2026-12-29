<template>
  <v-dialog
    :model-value="modelValue"
    max-width="440"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <v-card>
      <v-card-title class="text-subtitle-1">
        {{
          installment
            ? t("payments.installment.edit_title")
            : t("payments.installment.add_title")
        }}
      </v-card-title>
      <v-card-text>
        <v-text-field
          v-model="scadenza"
          type="date"
          :label="t('payments.installment.due')"
          density="comfortable"
          variant="outlined"
        />
        <v-text-field
          v-model.number="importo"
          type="number"
          step="0.01"
          :label="t('payments.installment.amount')"
          density="comfortable"
          variant="outlined"
          :hint="
            t('payments.installment.total_hint', { total: money(invoiceTotal) })
          "
          persistent-hint
        />
        <v-select
          v-model="methodId"
          :items="methods"
          item-title="label"
          item-value="id"
          :label="t('payments.installment.method')"
          density="comfortable"
          variant="outlined"
          clearable
          hide-details
          class="mt-3"
        />
        <v-alert
          v-if="problem && touched"
          type="error"
          variant="tonal"
          density="compact"
          class="mt-3"
        >
          {{ t(`payments.installment.problem.${problem}`) }}
        </v-alert>
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn variant="text" @click="emit('update:modelValue', false)">
          {{ t("common.cancel") }}
        </v-btn>
        <v-btn color="primary" :loading="saving" @click="submit">
          {{ t("common.save") }}
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { formatAmount } from "@shared/utils/format";
import { localizedErrorText } from "@shared/utils/apiError";
import { paymentsApi } from "../services/payments.service";
import { useToastStore } from "../stores/toast.store";
import type { InvoicePaymentRow, PaymentMethod } from "../types";
import { buildInstallmentBody, validateInstallment } from "./installmentModel";

const props = defineProps<{
  modelValue: boolean;
  invoiceId: number;
  invoiceTotal: number;
  currency?: string;
  methods: PaymentMethod[];
  /** Cuota a editar; null = alta. Con `suggest` se propone el importe que falta por repartir. */
  installment: InvoicePaymentRow | null;
  suggest?: number;
}>();
const emit = defineEmits<{
  "update:modelValue": [boolean];
  saved: [];
}>();

const { t, te, locale } = useI18n();
const toasts = useToastStore();

const scadenza = ref("");
const importo = ref<number | null>(null);
const methodId = ref<number | null>(null);
const saving = ref(false);
const touched = ref(false);

watch(
  () => [props.modelValue, props.installment?.id] as const,
  ([open]) => {
    if (!open) return;
    touched.value = false;
    const p = props.installment;
    scadenza.value = p ? String(p.scadenza).slice(0, 10) : "";
    importo.value = p ? Number(p.importo) : (props.suggest ?? null);
    methodId.value = p?.id_pagam_metodi ?? null;
  },
  { immediate: true },
);

const draft = computed(() => ({
  scadenza: scadenza.value,
  importo: importo.value,
  id_pagam_metodi: methodId.value,
}));
const problem = computed(() =>
  validateInstallment(draft.value, props.invoiceTotal),
);

function money(v: number): string {
  return formatAmount(v, props.currency, locale.value);
}

async function submit(): Promise<void> {
  touched.value = true;
  if (problem.value) return;
  saving.value = true;
  try {
    if (props.installment) {
      await paymentsApi.updateInstallment(
        buildInstallmentBody(draft.value, { id: props.installment.id }),
      );
    } else {
      await paymentsApi.createInstallment(
        buildInstallmentBody(draft.value, { id_fattura: props.invoiceId }),
      );
    }
    toasts.push("success", t("payments.installment.saved"));
    emit("update:modelValue", false);
    emit("saved");
  } catch (e) {
    toasts.push("error", localizedErrorText(e, { t, te }));
  } finally {
    saving.value = false;
  }
}
</script>
