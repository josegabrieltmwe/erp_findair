<template>
  <v-card variant="flat" class="inv-pay-card">
    <v-card-title class="text-subtitle-1 d-flex align-center">
      <v-icon icon="mdi-cash-multiple" size="20" class="me-2" />
      {{ t("payments.invoice.title") }}
      <v-chip v-if="data" size="x-small" class="ms-2" variant="tonal">{{
        data.payments.length
      }}</v-chip>
      <v-spacer />
      <v-btn
        v-if="canRegenerate && data"
        size="small"
        variant="text"
        class="me-2"
        prepend-icon="mdi-plus"
        @click="openInstallment(null)"
      >
        {{ t("payments.installment.add") }}
      </v-btn>
      <v-btn
        v-if="canRegenerate"
        size="small"
        variant="tonal"
        prepend-icon="mdi-calendar-refresh-outline"
        :loading="regenerating"
        @click="regenerate"
      >
        {{ t("payments.invoice.regenerate") }}
      </v-btn>
    </v-card-title>
    <v-divider />
    <div v-if="loading" class="d-flex justify-center pa-6">
      <v-progress-circular indeterminate color="primary" size="28" />
    </div>
    <div v-else-if="failed" class="pa-4 text-medium-emphasis">
      {{ t("payments.invoice.load_failed") }}
    </div>
    <div
      v-else-if="data && !data.payments.length"
      class="pa-4 text-medium-emphasis"
    >
      {{ t("payments.invoice.empty") }}
    </div>
    <template v-if="!loading && !failed && data && data.payments.length">
      <v-table density="comfortable">
        <thead>
          <tr>
            <th>{{ t("payments.col.due") }}</th>
            <th class="text-end">{{ t("payments.col.amount") }}</th>
            <th>{{ t("payments.col.method") }}</th>
            <th>{{ t("payments.col.status") }}</th>
            <th>{{ t("payments.col.closed") }}</th>
            <th v-if="canCollect || canRegenerate"></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="p in data.payments" :key="p.id">
            <td>{{ p.scadenza }}</td>
            <td class="text-end">{{ money(p.importo) }}</td>
            <td>{{ methodLabel(p.id_pagam_metodi) }}</td>
            <td>
              <v-chip
                :color="statusColor(statusOf(p))"
                size="small"
                label
                variant="tonal"
              >
                {{ t(`payments.status.${statusOf(p)}`) }}
              </v-chip>
            </td>
            <td>{{ isOpenRow(p) ? "—" : p.data_close }}</td>
            <td v-if="canCollect || canRegenerate" class="text-end">
              <template v-if="canRegenerate && isOpenRow(p)">
                <v-btn
                  icon="mdi-pencil-outline"
                  size="small"
                  variant="text"
                  :title="t('payments.installment.edit')"
                  @click="openInstallment(p)"
                />
                <v-btn
                  icon="mdi-delete-outline"
                  size="small"
                  variant="text"
                  color="error"
                  :loading="removing === p.id"
                  :title="t('payments.installment.remove')"
                  @click="removeInstallment(p)"
                />
              </template>
              <v-btn
                v-if="canCollect && isOpenRow(p)"
                size="small"
                variant="tonal"
                color="primary"
                @click="openCollect(p)"
              >
                {{ t("payments.actions.collect") }}
              </v-btn>
              <v-btn
                v-else-if="canCollect"
                size="small"
                variant="text"
                :loading="reopening === p.id"
                @click="reopen(p)"
              >
                {{ t("payments.actions.reopen") }}
              </v-btn>
            </td>
          </tr>
        </tbody>
      </v-table>
      <v-divider />
      <div class="d-flex flex-wrap ga-6 pa-4 text-body-2">
        <span
          >{{ t("payments.invoice.collected") }}:
          <strong>{{ money(data.total_paid) }}</strong></span
        >
        <span
          >{{ t("payments.invoice.pending") }}:
          <strong>{{ money(data.total_pending) }}</strong></span
        >
        <span
          >{{ t("payments.invoice.balance") }}:
          <strong>{{ money(data.balance) }}</strong></span
        >
        <v-spacer />
        <v-chip
          v-if="gap !== 0"
          size="small"
          color="warning"
          variant="tonal"
          prepend-icon="mdi-alert-outline"
        >
          {{
            gap > 0
              ? t("payments.installment.gap_missing", { amount: money(gap) })
              : t("payments.installment.gap_over", { amount: money(-gap) })
          }}
        </v-chip>
        <v-btn
          v-if="showPayOnline"
          size="small"
          color="primary"
          variant="flat"
          prepend-icon="mdi-credit-card-outline"
          @click="payOnlineOpen = true"
        >
          {{ t("payments.actions.pay_online") }}
        </v-btn>
      </div>
    </template>

    <PayOnlineDialog
      v-if="data"
      v-model="payOnlineOpen"
      :invoice-id="invoiceId"
      :pending="Number(data.total_pending)"
      :currency="data.currency"
      @paid="load"
    />

    <InstallmentDialog
      v-if="data"
      v-model="installmentOpen"
      :invoice-id="invoiceId"
      :invoice-total="Number(data.invoice_total)"
      :currency="data.currency"
      :methods="methods"
      :installment="installmentTarget"
      :suggest="gap > 0 ? gap : undefined"
      @saved="load"
    />

    <CollectDialog
      v-model="collectOpen"
      :payment="target"
      :methods="methods"
      :currency="data?.currency"
      @collected="load"
    />
  </v-card>
</template>

<script setup lang="ts">
import { todayLocal } from "@shared/utils/date";
import { computed, onMounted, ref, watch } from "vue";
import { useAccess } from "@shared/composables/useAccess";
import { useI18n } from "vue-i18n";
import { formatAmount } from "@shared/utils/format";
import { localizedErrorText } from "@shared/utils/apiError";
import { paymentsApi } from "../services/payments.service";
import { useToastStore } from "../stores/toast.store";
import { isOpenRow } from "../stores/payments.store";
import CollectDialog from "./CollectDialog.vue";
import InstallmentDialog from "./InstallmentDialog.vue";
import { scheduleGap } from "./installmentModel";
import PayOnlineDialog from "./PayOnlineDialog.vue";
import { canPayOnline } from "./payOnlineModel";
import type {
  InvoicePaymentRow,
  InvoicePayments,
  PaymentMethod,
  PaymentStatus,
} from "../types";

const props = defineProps<{
  invoiceId: number;
  canCollect: boolean;
  /** Mostrar «Regenerar plazos»: factura editable y permiso de escritura. */
  canRegenerate?: boolean;
}>();
const { t, te, locale } = useI18n();
const toasts = useToastStore();

// Cobro online con tarjeta (Checkout alojado): capacidad derivada del scope payment_gateways:write, independiente
// de `canCollect` (que gobierna el registro contable manual). Solo se ofrece si queda algo pendiente.
const { access } = useAccess();
const payOnlineOpen = ref(false);

const data = ref<InvoicePayments | null>(null);
const showPayOnline = computed(
  () =>
    canPayOnline(access.value) && Number(data.value?.total_pending ?? 0) > 0,
);
const methods = ref<PaymentMethod[]>([]);
const loading = ref(false);
const failed = ref(false);
const collectOpen = ref(false);
const target = ref<InvoicePaymentRow | null>(null);
const reopening = ref<number | null>(null);
const regenerating = ref(false);
const removing = ref<number | null>(null);
const installmentOpen = ref(false);
const installmentTarget = ref<InvoicePaymentRow | null>(null);
/** Total de la factura menos la suma de sus cuotas: distinto de 0 = plan de pagos descuadrado. */
const gap = computed(() =>
  data.value
    ? scheduleGap(Number(data.value.invoice_total), data.value.payments)
    : 0,
);

function openInstallment(p: InvoicePaymentRow | null): void {
  installmentTarget.value = p;
  installmentOpen.value = true;
}

async function removeInstallment(p: InvoicePaymentRow): Promise<void> {
  if (!window.confirm(t("payments.installment.remove_confirm"))) return;
  removing.value = p.id;
  try {
    await paymentsApi.deleteInstallment(p.id);
    toasts.push("success", t("payments.installment.removed"));
    await load();
  } catch (e) {
    toasts.push("error", localizedErrorText(e, { t, te }));
  } finally {
    removing.value = null;
  }
}

async function load(): Promise<void> {
  loading.value = true;
  failed.value = false;
  try {
    const res = await paymentsApi.forInvoice(props.invoiceId);
    data.value = {
      ...res,
      payments: (res.payments ?? []).map((p) => ({
        ...p,
        importo: Number(p.importo),
      })),
    };
  } catch {
    failed.value = true;
    data.value = null;
  } finally {
    loading.value = false;
  }
}

function statusOf(p: InvoicePaymentRow): PaymentStatus {
  if (p.status) return p.status;
  if (!isOpenRow(p)) return "paid";
  return p.scadenza && p.scadenza < todayLocal() ? "overdue" : "pending";
}

function statusColor(s: PaymentStatus): string {
  return ({ paid: "success", overdue: "error", pending: "warning" } as const)[
    s
  ];
}

function money(v: number | string): string {
  return formatAmount(v, data.value?.currency, locale.value);
}

function methodLabel(id: number | null): string {
  if (!id) return "—";
  return methods.value.find((m) => m.id === Number(id))?.label ?? `#${id}`;
}

function openCollect(p: InvoicePaymentRow): void {
  target.value = p;
  collectOpen.value = true;
}

async function regenerate(): Promise<void> {
  if (!window.confirm(t("payments.invoice.regenerate_confirm"))) return;
  regenerating.value = true;
  try {
    await paymentsApi.generateSchedule(props.invoiceId);
    toasts.push("success", t("payments.invoice.regenerate_done"));
    await load();
  } catch (e) {
    toasts.push("error", localizedErrorText(e, { t, te }));
  } finally {
    regenerating.value = false;
  }
}

async function reopen(p: InvoicePaymentRow): Promise<void> {
  if (!window.confirm(t("payments.invoice.reopen_confirm"))) return;
  reopening.value = p.id;
  try {
    await paymentsApi.reopen(p.id);
    toasts.push("success", t("payments.invoice.reopen_done"));
    await load();
  } catch (e) {
    toasts.push("error", e instanceof Error ? e.message : String(e));
  } finally {
    reopening.value = null;
  }
}

watch(
  () => props.invoiceId,
  () => void load(),
);
onMounted(async () => {
  void load();
  try {
    methods.value = await paymentsApi.methods();
  } catch {
    methods.value = [];
  }
});
</script>

<style scoped>
.inv-pay-card {
  border-radius: 14px;
  background: rgb(var(--v-theme-surface));
  border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  overflow: hidden;
}
</style>
