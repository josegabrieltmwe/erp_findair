<template>
  <v-dialog
    :model-value="modelValue"
    max-width="460"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <v-card>
      <v-card-title class="text-subtitle-1">
        {{ t("invoicing.currency_convert.title") }}
      </v-card-title>
      <v-card-text>
        <div class="text-body-2 text-medium-emphasis mb-3">
          {{ t("invoicing.currency_convert.intro") }}
        </div>
        <v-autocomplete
          v-model="currency"
          :items="items"
          item-title="title"
          item-value="sigla"
          :label="t('invoicing.currency_convert.currency')"
          :loading="loadingRates"
          density="comfortable"
          variant="outlined"
        />
        <v-text-field
          v-model.number="amount"
          type="number"
          step="0.01"
          min="0"
          :label="t('invoicing.currency_convert.amount')"
          density="comfortable"
          variant="outlined"
        />
        <v-text-field
          v-model="date"
          type="date"
          :label="t('invoicing.currency_convert.date')"
          :hint="t('invoicing.currency_convert.date_hint')"
          persistent-hint
          density="comfortable"
          variant="outlined"
        />
        <v-alert
          v-if="problem && touched"
          type="error"
          variant="tonal"
          density="compact"
          class="mt-3"
        >
          {{ t(`invoicing.currency_convert.problem.${problem}`) }}
        </v-alert>
        <v-alert
          v-if="result"
          :type="result.updated ? 'success' : 'info'"
          variant="tonal"
          density="compact"
          class="mt-3"
        >
          {{
            t(
              result.updated
                ? "invoicing.currency_convert.done"
                : "invoicing.currency_convert.unchanged",
              {
                eur: money(result.eur_amount),
                rate: result.rate,
                currency: result.currency,
              },
            )
          }}
        </v-alert>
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
        <v-btn variant="text" @click="emit('update:modelValue', false)">
          {{ t("common.close") }}
        </v-btn>
        <v-btn color="primary" :loading="saving" @click="submit">
          {{ t("invoicing.currency_convert.convert") }}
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
import { currencyService } from "@shared/services/currency.service";
import { invoiceService } from "../../services/invoice.service";
import {
  buildConvertBody,
  convertibleCurrencies,
  validateConvert,
} from "../../services/currencyConvert.logic";

const props = defineProps<{
  modelValue: boolean;
  invoiceId: number;
  /** Fecha de la factura (Y-m-d): la tasa que se aplica es la de ese día. */
  invoiceDate: string;
}>();
const emit = defineEmits<{
  "update:modelValue": [boolean];
  converted: [];
}>();

const { t, te, locale } = useI18n();

const rates = ref<
  { sigla: string; nome: string; rate_per_eur: number | null }[]
>([]);
const loadingRates = ref(false);
const currency = ref("");
const amount = ref<number | null>(null);
const date = ref("");
const saving = ref(false);
const touched = ref(false);
const error = ref("");
const result = ref<{
  currency: string;
  eur_amount: number;
  rate: number;
  updated: boolean;
} | null>(null);

const items = computed(() =>
  convertibleCurrencies(rates.value).map((c) => ({
    sigla: c.sigla,
    title: `${c.sigla} — ${c.nome}`,
  })),
);
const draft = computed(() => ({
  currency: currency.value,
  amount: amount.value,
  date: date.value,
}));
const problem = computed(() => validateConvert(draft.value));

function money(v: number): string {
  return formatAmount(v, "EUR", locale.value);
}

async function loadRates(): Promise<void> {
  if (rates.value.length) return;
  loadingRates.value = true;
  try {
    const res = await currencyService.getDayRates();
    rates.value = res.data?.rates ?? [];
  } catch {
    rates.value = [];
  } finally {
    loadingRates.value = false;
  }
}

async function submit(): Promise<void> {
  touched.value = true;
  error.value = "";
  result.value = null;
  if (problem.value) return;
  saving.value = true;
  try {
    result.value = await invoiceService.convertCurrency(
      buildConvertBody(props.invoiceId, draft.value),
    );
    if (result.value.updated) emit("converted");
  } catch (e) {
    error.value = localizedErrorText(e, { t, te });
  } finally {
    saving.value = false;
  }
}

watch(
  () => props.modelValue,
  (open) => {
    if (!open) return;
    touched.value = false;
    error.value = "";
    result.value = null;
    currency.value = "";
    amount.value = null;
    date.value = String(props.invoiceDate ?? "").slice(0, 10);
    void loadRates();
  },
  { immediate: true },
);
</script>
