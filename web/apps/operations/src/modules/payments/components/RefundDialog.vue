<template>
  <v-dialog
    :model-value="modelValue"
    max-width="560"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <v-card data-testid="refund-dialog">
      <v-card-title>{{
        t("payments.online_list.refunds_of", { id: payment.id })
      }}</v-card-title>
      <v-card-text class="d-flex flex-column ga-3">
        <v-alert
          v-if="loadError"
          type="error"
          variant="tonal"
          density="compact"
          >{{ loadError }}</v-alert
        >
        <v-progress-linear v-else-if="loading" indeterminate />
        <template v-else>
          <v-table density="compact">
            <tbody>
              <tr v-if="!refunds.length">
                <td class="text-medium-emphasis">
                  {{ t("payments.online_list.no_refunds") }}
                </td>
              </tr>
              <tr v-for="r in refunds" :key="r.id">
                <td>{{ date(r.created_at) }}</td>
                <td>
                  {{ t(`payments.online_list.refund_status.${r.status}`) }}
                </td>
                <td class="text-end">{{ money(r.amount_minor) }}</td>
              </tr>
            </tbody>
          </v-table>

          <template v-if="canRefund && maxMinor > 0">
            <div class="text-body-2">
              {{
                t("payments.online_list.refundable", {
                  amount: money(maxMinor),
                })
              }}
            </div>
            <v-text-field
              v-model="amount"
              :label="t('payments.online_list.amount')"
              :error-messages="
                touched && amountError
                  ? t(`payments.online_list.amount_error.${amountError}`)
                  : ''
              "
              inputmode="decimal"
              density="compact"
              data-testid="refund-amount"
              @blur="touched = true"
            />
            <v-select
              v-model="reason"
              :items="reasons"
              :label="t('payments.online_list.reason')"
              density="compact"
            />
            <v-alert type="info" variant="tonal" density="compact">{{
              t("payments.online_list.credit_note_auto")
            }}</v-alert>
          </template>
          <v-alert
            v-if="submitError"
            type="error"
            variant="tonal"
            density="compact"
            >{{ submitError }}</v-alert
          >
          <v-alert
            v-if="outcome"
            :type="outcome === 'done' ? 'success' : 'info'"
            variant="tonal"
            density="compact"
          >
            {{ t(`payments.online_list.outcome.${outcome}`) }}
          </v-alert>
        </template>
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn variant="text" @click="emit('update:modelValue', false)">{{
          t("payments.online_list.close")
        }}</v-btn>
        <v-btn
          v-if="canRefund && maxMinor > 0 && !outcome"
          color="primary"
          variant="flat"
          :loading="sending"
          :disabled="loading || amountError !== null"
          data-testid="refund-submit"
          @click="submit"
        >
          {{ t("payments.online_list.request_refund") }}
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { formatAmount } from "@shared/utils/format";
import { minorToMajor } from "@shared/utils/displayCurrencyCore";
import { useAccess } from "@shared/composables/useAccess";
import {
  PAY_REFUND_REASONS,
  payRefunds,
  type PayPayment,
  type PayRefund,
  type PayRefundReason,
} from "@shared/payment_gateways/services/paymentGateways.service";
import { newIdempotencyKey, toMinor, normalizeAmount } from "./payOnlineModel";
import {
  canRequestRefund,
  refundableMinor,
  validateRefundAmount,
} from "./refundModel";

const props = defineProps<{ modelValue: boolean; payment: PayPayment }>();
const emit = defineEmits<{ "update:modelValue": [boolean]; changed: [] }>();
const { t, locale } = useI18n();
const { access } = useAccess();

const refunds = ref<PayRefund[]>([]);
const loading = ref(true);
const loadError = ref("");
const amount = ref("");
const reason = ref<PayRefundReason>("requested_by_customer");
const touched = ref(false);
const sending = ref(false);
const submitError = ref("");
const outcome = ref<"" | "done" | "awaiting">("");
/** Una clave por intento: un reintento de red repite la misma y no duplica; cambiar los datos crea otra. */
let key = newIdempotencyKey();
watch([amount, reason], () => {
  key = newIdempotencyKey();
});

const canRefund = computed(() => canRequestRefund(access.value, props.payment));
const maxMinor = computed(() => refundableMinor(props.payment, refunds.value));
const amountError = computed(() =>
  validateRefundAmount(amount.value, maxMinor.value),
);
const reasons = computed(() =>
  PAY_REFUND_REASONS.filter((r) => r !== "surcharge_waived").map((value) => ({
    value,
    title: t(`pay_refunds.reason_${value}`),
  })),
);

function money(minor: number): string {
  return formatAmount(
    minorToMajor(minor, props.payment.currency),
    props.payment.currency || "EUR",
    locale.value,
  );
}
function date(v: string | null): string {
  return v ? new Date(v.replace(" ", "T")).toLocaleString(locale.value) : "—";
}
function message(e: unknown): string {
  return e instanceof Error && e.message
    ? e.message
    : t("payments.online_list.error");
}

async function load(): Promise<void> {
  loading.value = true;
  loadError.value = "";
  try {
    refunds.value = await payRefunds.listForPayment(props.payment.id);
  } catch (e) {
    // Sin la lista no se puede saber lo reembolsable: no se ofrece el formulario.
    loadError.value = message(e);
  } finally {
    loading.value = false;
  }
}

async function submit(): Promise<void> {
  const value = normalizeAmount(amount.value);
  if (
    sending.value ||
    amountError.value !== null ||
    value === null ||
    toMinor(value) === null
  )
    return;
  sending.value = true;
  submitError.value = "";
  try {
    const res = await payRefunds.request({
      payment_id: props.payment.id,
      amount: value,
      currency: props.payment.currency || "EUR",
      reason: reason.value,
      idempotency_key: key,
    });
    outcome.value = res.awaiting_approval ? "awaiting" : "done";
    emit("changed");
    await load();
  } catch (e) {
    submitError.value = message(e);
  } finally {
    sending.value = false;
  }
}

onMounted(load);
</script>
