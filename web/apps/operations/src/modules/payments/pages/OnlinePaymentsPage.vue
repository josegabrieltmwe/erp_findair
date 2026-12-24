<template>
  <div class="online-page">
    <div class="online-toolbar">
      <v-btn
        variant="text"
        prepend-icon="mdi-arrow-left"
        :to="{ name: 'payments' }"
        >{{ t("payments.pending.back") }}</v-btn
      >
      <h1 class="online-title">{{ t("payments.online_list.title") }}</h1>
      <v-chip v-if="!loading && !error" size="small" variant="tonal">{{
        total
      }}</v-chip>
      <v-spacer />
      <v-select
        v-model="purpose"
        :items="purposeItems"
        :label="t('payments.online_list.type')"
        density="compact"
        hide-details
        clearable
        class="online-filter"
      />
      <v-select
        v-model="status"
        :items="statusItems"
        :label="t('payments.online_list.status')"
        density="compact"
        hide-details
        clearable
        class="online-filter"
      />
      <v-btn
        variant="tonal"
        prepend-icon="mdi-refresh"
        :loading="loading"
        @click="load"
        >{{ t("payments.pending.refresh") }}</v-btn
      >
    </div>

    <!-- Ante un fallo no se pinta una lista vacía. -->
    <v-alert v-if="error" type="error" variant="tonal" density="compact">{{
      error
    }}</v-alert>
    <v-progress-linear v-else-if="loading" indeterminate />
    <v-alert
      v-else-if="!rows.length"
      type="info"
      variant="tonal"
      density="compact"
      >{{ t("payments.online_list.empty") }}</v-alert
    >
    <template v-else>
      <v-table density="comfortable">
        <thead>
          <tr>
            <th>{{ t("payments.online_list.date") }}</th>
            <th>{{ t("payments.online_list.customer") }}</th>
            <th>{{ t("payments.online_list.type") }}</th>
            <th>{{ t("payments.online_list.status") }}</th>
            <th class="text-end">{{ t("payments.online_list.amount") }}</th>
            <th class="text-end">{{ t("payments.online_list.refunded") }}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="p in rows" :key="p.id" :data-testid="`online-row-${p.id}`">
            <td>{{ date(p.created_at) }}</td>
            <td>
              {{
                p.customer_name || (p.customer_id ? `#${p.customer_id}` : "—")
              }}
            </td>
            <td>
              {{
                p.purpose ? t(`payments.online_list.purpose.${p.purpose}`) : "—"
              }}
              <span v-if="p.shipment_id" class="text-medium-emphasis"
                >#{{ p.shipment_id }}</span
              >
            </td>
            <td>{{ statusText(p.status) }}</td>
            <td class="text-end">{{ money(p.amount_minor, p.currency) }}</td>
            <td class="text-end">
              {{ p.refunded_minor ? money(p.refunded_minor, p.currency) : "—" }}
            </td>
            <td class="text-end">
              <v-btn
                size="small"
                variant="tonal"
                prepend-icon="mdi-cash-refund"
                @click="open(p)"
                >{{ t("payments.online_list.refunds") }}</v-btn
              >
            </td>
          </tr>
        </tbody>
      </v-table>
      <v-pagination
        v-model="page"
        :length="Math.max(1, Math.ceil(total / perPage))"
        :total-visible="7"
        density="comfortable"
      />
    </template>

    <RefundDialog
      v-if="target"
      :key="target.id"
      v-model="dialog"
      :payment="target"
      @changed="load"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { formatAmount } from "@shared/utils/format";
import {
  PAY_PAYMENT_PURPOSES,
  payPayments,
  type PayPayment,
} from "@shared/payment_gateways/services/paymentGateways.service";
import RefundDialog from "../components/RefundDialog.vue";

/** «Cobros con tarjeta»: todos los cobros online del partner del token, con sus reembolsos. */
const STATUSES = [
  "requires_action",
  "processing",
  "succeeded",
  "failed",
  "canceled",
  "partially_refunded",
  "refunded",
  "disputed",
  "charged_back",
  "unknown",
  "created",
];
const { t, te, locale } = useI18n();

const rows = ref<PayPayment[]>([]);
const total = ref(0);
const perPage = ref(25);
const page = ref(1);
const purpose = ref<string | null>(null);
const status = ref<string | null>(null);
const loading = ref(false);
const error = ref("");
const target = ref<PayPayment | null>(null);
const dialog = ref(false);

const purposeItems = computed(() =>
  PAY_PAYMENT_PURPOSES.map((value) => ({
    value,
    title: t(`payments.online_list.purpose.${value}`),
  })),
);
const statusItems = computed(() =>
  STATUSES.map((value) => ({ value, title: statusText(value) })),
);

function statusText(s: string): string {
  const k = `payments.online_list.payment_status.${s}`;
  return te(k) ? t(k) : s;
}
function money(
  minor: number | null | undefined,
  currency: string | null | undefined,
): string {
  return formatAmount(
    Number(minor ?? 0) / 100,
    currency || "EUR",
    locale.value,
  );
}
function date(v: string | null | undefined): string {
  return v ? new Date(v.replace(" ", "T")).toLocaleString(locale.value) : "—";
}

async function load(): Promise<void> {
  loading.value = true;
  error.value = "";
  try {
    const res = await payPayments.page({
      page: page.value,
      status: status.value ?? undefined,
      purpose: purpose.value ?? undefined,
    });
    rows.value = res.rows;
    total.value = res.total;
    perPage.value = res.perPage;
  } catch (e) {
    rows.value = [];
    total.value = 0;
    error.value =
      e instanceof Error && e.message
        ? e.message
        : t("payments.online_list.error");
  } finally {
    loading.value = false;
  }
}

function open(p: PayPayment): void {
  target.value = p;
  dialog.value = true;
}

watch(page, () => void load());
watch([purpose, status], () => {
  if (page.value === 1) void load();
  else page.value = 1;
});
watch(dialog, (isOpen) => {
  if (!isOpen) target.value = null;
});
onMounted(() => void load());
</script>

<style scoped>
.online-page {
  padding: 16px 20px 40px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.online-toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.online-title {
  font-size: 1.25rem;
  font-weight: 600;
}
.online-filter {
  min-width: 180px;
  max-width: 220px;
}
</style>
