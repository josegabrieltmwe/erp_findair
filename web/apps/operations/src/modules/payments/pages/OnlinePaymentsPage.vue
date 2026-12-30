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
    <div v-else class="online-list">
      <ListingDataView
        :source="listSource"
        :headers="listHeaders"
        :selected="[]"
        mode="paginated"
        :sort-key-map="{}"
        :selectable="false"
      >
        <template #[`cell.date`]="{ item }">{{
          date((item as OnlineRow).created_at)
        }}</template>
        <template #[`cell.customer`]="{ item }">{{
          (item as OnlineRow).customer_name ||
          ((item as OnlineRow).customer_id
            ? `#${(item as OnlineRow).customer_id}`
            : "—")
        }}</template>
        <template #[`cell.type`]="{ item }">
          {{
            (item as OnlineRow).purpose
              ? t(`payments.online_list.purpose.${(item as OnlineRow).purpose}`)
              : "—"
          }}
          <span
            v-if="(item as OnlineRow).shipment_id"
            class="text-medium-emphasis"
            >#{{ (item as OnlineRow).shipment_id }}</span
          >
        </template>
        <template #[`cell.status`]="{ item }">{{
          statusText((item as OnlineRow).status)
        }}</template>
        <template #[`cell.amount`]="{ item }">{{
          money((item as OnlineRow).amount_minor, (item as OnlineRow).currency)
        }}</template>
        <template #[`cell.refunded`]="{ item }">{{
          (item as OnlineRow).refunded_minor
            ? money(
                (item as OnlineRow).refunded_minor,
                (item as OnlineRow).currency,
              )
            : "—"
        }}</template>
        <template #[`cell.actions`]="{ item }">
          <v-btn
            size="small"
            variant="tonal"
            prepend-icon="mdi-cash-refund"
            :data-testid="`online-row-${listSource.rowOf((item as OnlineRow).id)?.id}`"
            @click.stop="open(listSource.rowOf((item as OnlineRow).id)!)"
            >{{ t("payments.online_list.refunds") }}</v-btn
          >
        </template>
      </ListingDataView>
    </div>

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
import { minorToMajor } from "@shared/utils/displayCurrencyCore";
import {
  PAY_PAYMENT_PURPOSES,
  payPayments,
  type PayPayment,
} from "@shared/payment_gateways/services/paymentGateways.service";
import ListingDataView from "@shared/listing/ListingDataView.vue";
import { usePagedListSource } from "@shared/listing/usePagedListSource";
import type { DataTableHeader } from "@shared/listing/types";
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
    minorToMajor(Number(minor ?? 0), currency),
    currency || "EUR",
    locale.value,
  );
}
function date(v: string | null | undefined): string {
  return v ? new Date(v.replace(" ", "T")).toLocaleString(locale.value) : "—";
}

/** El `id` de la fila del listado es numérico (posición); el id público `pay_…` sigue en la fila original (`rowOf`). */
type OnlineRow = Omit<PayPayment, "id"> & { id: number };
const listSource = usePagedListSource({
  rows,
  total,
  page,
  perPage,
  loading,
  reload: () => load(),
});
const listHeaders = computed<DataTableHeader[]>(() => [
  { title: t("payments.online_list.date"), key: "date", sortable: false },
  {
    title: t("payments.online_list.customer"),
    key: "customer",
    sortable: false,
  },
  { title: t("payments.online_list.type"), key: "type", sortable: false },
  { title: t("payments.online_list.status"), key: "status", sortable: false },
  {
    title: t("payments.online_list.amount"),
    key: "amount",
    sortable: false,
    align: "end",
  },
  {
    title: t("payments.online_list.refunded"),
    key: "refunded",
    sortable: false,
    align: "end",
  },
  { title: "", key: "actions", sortable: false, align: "end" },
]);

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
/* Columna flex: Vuetify da a .v-alert `flex: 1 1 0%`, que en vertical colapsa su alto y recorta el texto. */
.online-page > * {
  flex: 0 0 auto;
}
/* Alto acotado: el paginado vive dentro del listado, como en el resto de listados. */
.online-list {
  display: flex;
  flex-direction: column;
  height: clamp(380px, 60vh, 720px);
  position: relative;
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
