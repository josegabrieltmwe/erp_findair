<template>
  <div class="pay-page">
    <div class="pay-toolbar">
      <v-tabs
        :model-value="store.view"
        density="comfortable"
        color="primary"
        @update:model-value="onViewChange"
      >
        <v-tab value="credit" prepend-icon="mdi-cash-plus">{{
          t("payments.list.view_credit")
        }}</v-tab>
        <v-tab value="debit" prepend-icon="mdi-cash-minus">{{
          t("payments.list.view_debit")
        }}</v-tab>
        <v-tab value="overdue" prepend-icon="mdi-clock-alert-outline">{{
          t("payments.list.view_overdue")
        }}</v-tab>
      </v-tabs>
      <v-spacer />
      <!-- Cola de cobro online (api_pay_pending_invoices): solo con invoices:read + payment_gateways:read. -->
      <v-btn
        v-if="canSeePending"
        variant="tonal"
        color="primary"
        prepend-icon="mdi-file-clock-outline"
        :to="{ name: 'payments-pending-invoices' }"
      >
        {{ t("payments.nav.pending_invoices") }}
      </v-btn>
      <!-- Recargos y autorizaciones de cobro (módulo payment_gateways): solo con payment_gateways:read. -->
      <v-btn
        v-if="canSeeSurcharges"
        variant="tonal"
        prepend-icon="mdi-credit-card-outline"
        :to="{ name: 'payments-online' }"
      >
        {{ t("payments.nav.online_payments") }}
      </v-btn>
      <v-btn
        v-if="canSeeSurcharges"
        variant="tonal"
        prepend-icon="mdi-cash-refund"
        :to="{ name: 'payments-refunds' }"
      >
        {{ t("payments.nav.refunds") }}
      </v-btn>
      <v-btn
        v-if="canSeeSurcharges"
        variant="tonal"
        prepend-icon="mdi-scale-balance"
        :to="{ name: 'payments-surcharges' }"
      >
        {{ t("payments.nav.surcharges") }}
      </v-btn>
      <v-btn
        v-if="canSeeSurcharges"
        variant="tonal"
        prepend-icon="mdi-credit-card-check-outline"
        :to="{ name: 'payments-authorizations' }"
      >
        {{ t("payments.nav.authorizations") }}
      </v-btn>
      <v-btn
        variant="tonal"
        prepend-icon="mdi-chart-bar"
        :to="{ name: 'payments-aging' }"
      >
        {{ t("payments.nav.aging") }}
      </v-btn>
      <v-btn
        variant="tonal"
        prepend-icon="mdi-email-alert-outline"
        :to="{ name: 'payments-reminders' }"
      >
        {{ t("payments.nav.reminders") }}
      </v-btn>
      <v-btn
        v-if="caps.canReconcile"
        variant="tonal"
        prepend-icon="mdi-bank-transfer"
        :to="{ name: 'payments-reconciliation' }"
      >
        {{ t("payments.nav.reconciliation") }}
      </v-btn>
    </div>

    <!-- Filtros -->
    <section class="pay-filters">
      <div class="pay-field pay-field--wide">
        <CustomerPicker
          :model-value="store.filters.id_anagrafica"
          :label="t('payments.list.customer')"
          @update:model-value="(v) => store.setFilters({ id_anagrafica: v })"
        />
      </div>
      <v-select
        v-if="store.view !== 'overdue'"
        :model-value="store.query.statop"
        :items="statusItems"
        :label="t('payments.list.status')"
        density="comfortable"
        variant="outlined"
        clearable
        hide-details
        class="pay-field"
        @update:model-value="
          (v) => store.setFilters({ statop: v ?? undefined })
        "
      />
      <v-select
        v-else
        :model-value="
          store.filters.statop === '10' || store.filters.statop === '30'
            ? store.filters.statop
            : null
        "
        :items="overdueItems"
        :label="t('payments.list.overdue_days')"
        density="comfortable"
        variant="outlined"
        clearable
        hide-details
        class="pay-field"
        @update:model-value="
          (v) => store.setFilters({ statop: v ?? undefined })
        "
      />
      <v-select
        :model-value="store.filters.id_pagam_metodi"
        :items="store.methods"
        item-title="label"
        item-value="id"
        :label="t('payments.list.method')"
        density="comfortable"
        variant="outlined"
        clearable
        hide-details
        class="pay-field"
        @update:model-value="
          (v) => store.setFilters({ id_pagam_metodi: v ?? null })
        "
      />
      <v-text-field
        :model-value="store.filters.scad_dal"
        type="date"
        :label="t('payments.list.due_from')"
        density="comfortable"
        variant="outlined"
        clearable
        hide-details
        class="pay-field"
        @update:model-value="
          (v) => store.setFilters({ scad_dal: v || undefined })
        "
      />
      <v-text-field
        :model-value="store.filters.scad_al"
        type="date"
        :label="t('payments.list.due_to')"
        density="comfortable"
        variant="outlined"
        clearable
        hide-details
        class="pay-field"
        @update:model-value="
          (v) => store.setFilters({ scad_al: v || undefined })
        "
      />
      <v-text-field
        :model-value="store.filters.close_dal"
        type="date"
        :label="t('payments.list.closed_from')"
        density="comfortable"
        variant="outlined"
        clearable
        hide-details
        class="pay-field"
        @update:model-value="
          (v) => store.setFilters({ close_dal: v || undefined })
        "
      />
      <v-text-field
        :model-value="store.filters.close_al"
        type="date"
        :label="t('payments.list.closed_to')"
        density="comfortable"
        variant="outlined"
        clearable
        hide-details
        class="pay-field"
        @update:model-value="
          (v) => store.setFilters({ close_al: v || undefined })
        "
      />
      <v-text-field
        :model-value="store.filters.importo"
        type="number"
        step="0.01"
        :label="t('payments.list.amount')"
        density="comfortable"
        variant="outlined"
        clearable
        hide-details
        class="pay-field"
        @update:model-value="onAmountFilter"
      />
      <v-btn variant="text" @click="store.resetFilters()">{{
        t("payments.list.clear_filters")
      }}</v-btn>
    </section>

    <!-- Resumen + acciones -->
    <div class="pay-summary">
      <div>
        <span class="pay-count">{{ store.total }}</span>
        <span class="text-medium-emphasis ms-2">{{
          t("payments.list.installments")
        }}</span>
        <span class="ms-4 text-medium-emphasis">
          {{ t("payments.list.total_amount") }}:
          <strong class="text-high-emphasis">{{
            moneyEq(store.totalAmount, store.currency)
          }}</strong>
        </span>
        <span
          v-if="otherCurrencies.length"
          class="ms-4 text-medium-emphasis"
          data-testid="other-currencies"
        >
          {{ t("payments.list.other_currencies") }}:
          <strong
            v-for="(o, i) in otherCurrencies"
            :key="o.currency"
            class="text-high-emphasis"
            >{{ i ? " · " : "" }}{{ moneyEq(o.amount, o.currency) }}</strong
          >
        </span>
        <span
          v-if="store.amountLegal"
          class="ms-4 text-error"
          :title="t('payments.list.customer_legal')"
        >
          <v-icon icon="mdi-gavel" size="small" class="me-1" />
          {{ t("payments.list.legal_amount") }}:
          <strong>{{ moneyEq(store.amountLegal, store.currency) }}</strong>
        </span>
      </div>
      <v-spacer />
      <v-btn
        v-if="caps.canCollect && store.selected.length"
        color="primary"
        prepend-icon="mdi-cash-check"
        @click="bulkOpen = true"
      >
        {{
          t("payments.list.collect_selected", { count: store.selected.length })
        }}
      </v-btn>
      <v-btn
        v-if="caps.canRead"
        variant="tonal"
        prepend-icon="mdi-file-delimited-outline"
        :loading="exporting"
        @click="exportCsv"
      >
        {{ t("payments.list.export_csv") }}
      </v-btn>
      <v-btn
        variant="text"
        icon="mdi-refresh"
        :title="t('common.refresh')"
        @click="store.load()"
      />
    </div>

    <v-alert v-if="store.error" type="error" variant="tonal" density="compact">
      {{ t("payments.list.load_failed") }}
    </v-alert>

    <div class="pay-list">
      <ListingDataView
        :source="listSource"
        :headers="headers"
        :selected="selectedRowsForList"
        mode="paginated"
        :sort-key-map="sortKeyMap"
        :selectable="caps.canCollect"
        :item-selectable="isSelectableRow"
        @update:selected="onSelectedChange"
        @row-click="onRowClick"
      >
        <template #[`cell.numero`]="{ item }">
          <span class="font-weight-medium">{{ (item as ListRow).numero }}</span>
          <div class="text-caption text-medium-emphasis">
            {{ (item as ListRow).data_fattura }}
          </div>
        </template>
        <template #[`cell.rag_soc`]="{ item }">
          <span
            :class="{
              'text-error':
                (item as ListRow).legale || (item as ListRow).bloccato,
              'font-weight-bold': (item as ListRow).legale,
            }"
          >
            {{ (item as ListRow).legale ? "* " : ""
            }}{{ (item as ListRow).rag_soc }}
          </span>
          <v-icon
            v-if="(item as ListRow).legale"
            icon="mdi-gavel"
            color="error"
            size="small"
            class="ms-1"
            :title="t('payments.list.customer_legal')"
          />
          <v-icon
            v-if="(item as ListRow).bloccato"
            icon="mdi-lock-alert-outline"
            color="error"
            size="small"
            class="ms-1"
            :title="t('payments.list.customer_blocked')"
          />
        </template>
        <template #[`cell.importo`]="{ item }">{{
          rowAmount(item as ListRow)
        }}</template>
        <template #[`cell.scadenza`]="{ item }">
          {{ (item as ListRow).scadenza }}
          <div
            v-if="(item as ListRow).status === 'overdue'"
            class="text-caption text-error"
          >
            {{
              t("payments.list.days_overdue", {
                days: (item as ListRow).days_overdue,
              })
            }}
          </div>
        </template>
        <template #[`cell.data_close`]="{ item }">{{
          isOpenRow(item as ListRow) ? "—" : (item as ListRow).data_close
        }}</template>
        <template #[`cell.id_pagam_metodi`]="{ item }">{{
          methodLabel((item as ListRow).id_pagam_metodi)
        }}</template>
        <template #[`cell.status`]="{ item }">
          <v-chip
            :color="statusColor((item as ListRow).status)"
            size="small"
            label
            variant="tonal"
          >
            {{ t(`payments.status.${(item as ListRow).status}`) }}
          </v-chip>
        </template>
        <template #[`cell.actions`]="{ item }">
          <v-btn
            v-if="caps.canCollect && isOpenRow(item as ListRow)"
            size="small"
            variant="tonal"
            color="primary"
            @click.stop="openCollect(item as ListRow)"
          >
            {{ t("payments.actions.collect") }}
          </v-btn>
        </template>
      </ListingDataView>
    </div>

    <CollectDialog
      v-model="collectOpen"
      :payment="collectTarget"
      :methods="store.methods"
      :currency="collectTarget?.valuta_sigla"
      @collected="store.load()"
    />
    <BulkCollectDialog
      v-model="bulkOpen"
      :rows="store.selectedRows"
      @collected="onBulkDone"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useI18n } from "vue-i18n";
import { formatAmount, formatAmountWithEquivalent } from "@shared/utils/format";
import {
  usePaymentsStore,
  isOpenRow,
  type PaymentView,
} from "../stores/payments.store";
import { useToastStore } from "../stores/toast.store";
import { paymentsApi, toCsv, downloadCsv } from "../services/payments.service";
import { capabilities } from "../env";
import { useAccess } from "@shared/composables/useAccess";
import { canListPendingInvoices } from "../components/pendingInvoicesModel";
import { canViewSurcharges } from "../components/surchargesModel";
import ListingDataView from "@shared/listing/ListingDataView.vue";
import type { ListSource } from "@shared/listing/types";
import CustomerPicker from "../components/CustomerPicker.vue";
import CollectDialog from "../components/CollectDialog.vue";
import BulkCollectDialog from "../components/BulkCollectDialog.vue";
import type {
  PaymentRow,
  PaymentSortKey,
  PaymentStatop,
  PaymentStatus,
} from "../types";

const { t, locale } = useI18n();
const route = useRoute();
const router = useRouter();
const store = usePaymentsStore();
const toasts = useToastStore();
const caps = capabilities();
// Acceso a la cola «Facturas pendientes de cobro»: ambos scopes de lectura (el API responde 403 si falta alguno).
const { access } = useAccess();
const canSeePending = computed(() => canListPendingInvoices(access.value));
/** Recargos y autorizaciones de cobro: payment_gateways:read. */
const canSeeSurcharges = computed(() => canViewSurcharges(access.value));

const collectOpen = ref(false);
const collectTarget = ref<PaymentRow | null>(null);
const bulkOpen = ref(false);
const exporting = ref(false);

const statusItems = computed(() =>
  (["O", "C", "SC"] as const).map((v) => ({
    value: v,
    title: t(`payments.statop.${v}`),
  })),
);
const overdueItems = computed(() =>
  (["10", "30"] as const).map((v) => ({
    value: v,
    title: t(`payments.statop.${v}`),
  })),
);

const headers = computed(() => [
  { title: t("payments.col.invoice"), key: "numero", sortable: true },
  { title: t("payments.col.customer"), key: "rag_soc", sortable: true },
  {
    title: t("payments.col.amount"),
    key: "importo",
    align: "end" as const,
    sortable: true,
  },
  { title: t("payments.col.due"), key: "scadenza", sortable: true },
  { title: t("payments.col.closed"), key: "data_close", sortable: true },
  { title: t("payments.col.method"), key: "id_pagam_metodi", sortable: false },
  { title: t("payments.col.status"), key: "status", sortable: false },
  { title: "", key: "actions", sortable: false, align: "end" as const },
]);

const SORTABLE: PaymentSortKey[] = [
  "scadenza",
  "importo",
  "data_close",
  "numero",
  "data_fattura",
  "rag_soc",
  "id",
];

/** Solo las cuotas abiertas entran en un cobro masivo. */
function isSelectableRow(row: Record<string, unknown>): boolean {
  return isOpenRow(row as unknown as PaymentRow);
}

type ListRow = PaymentRow & Record<string, unknown>;

/** Adaptador del store al contrato ListSource del listado común (paginado servidor; sin modo scroll por la selección). */
const listSource = computed<ListSource<ListRow>>(() => ({
  total: store.total,
  rows: store.rows as ListRow[],
  loading: store.loading,
  error: store.error,
  page: store.page,
  perPage: store.perPage,
  sort: store.sort,
  sortDir: store.sortDir,
  loadPage: async (p: number) => store.setPage(p),
  loadMore: async () => undefined,
  refresh: () => store.load(),
  setSort: (key: string, dir: "ASC" | "DESC") => {
    const k = SORTABLE.includes(key as PaymentSortKey)
      ? (key as PaymentSortKey)
      : "scadenza";
    store.setSort(k, dir);
  },
  setPerPage: (n: number) => store.setPerPage(n),
}));
const sortKeyMap: Record<string, string> = Object.fromEntries(
  SORTABLE.map((k) => [k, k]),
);
const selectedRowsForList = computed(() => store.selectedRows as ListRow[]);
function onSelectedChange(rows: { id: number }[]): void {
  store.setSelected(rows.map((r) => r.id));
}

function onAmountFilter(v: string | number | null): void {
  const n = v === null || v === "" ? null : Number(v);
  store.setFilters({ importo: n !== null && Number.isFinite(n) ? n : null });
}

function onViewChange(v: unknown): void {
  const view = v as PaymentView;
  if (view === store.view) return;
  // Al cambiar de vista el filtro de estado cambia de significado: se limpia.
  store.filters = { ...store.filters, statop: undefined };
  store.setView(view);
}

/** Totales del resumen: importe real y, si hay moneda de visualización elegida, su equivalencia (sin sumar monedas). */
function moneyEq(v: number, cur?: string): string {
  return formatAmountWithEquivalent(v, cur, locale.value);
}
function money(v: number, cur?: string): string {
  return formatAmount(v, cur, locale.value);
}

/** Totales en monedas distintas de la principal: se muestran aparte, nunca sumados. */
const otherCurrencies = computed(() =>
  store.byCurrency.filter((c) => c.currency !== store.currency),
);

function rowAmount(row: PaymentRow): string {
  return money(row.importo, row.valuta_sigla);
}

function methodLabel(id: number | null): string {
  if (!id) return "—";
  return store.methods.find((m) => m.id === Number(id))?.label ?? `#${id}`;
}

function statusColor(s: PaymentStatus): string {
  return (
    ({ paid: "success", overdue: "error", pending: "warning" } as const)[s] ??
    "grey"
  );
}

function openCollect(row: PaymentRow): void {
  collectTarget.value = row;
  collectOpen.value = true;
}

function onBulkDone(): void {
  store.setSelected([]);
  void store.load();
}

function onRowClick(row: { id: number }): void {
  const item = store.rows.find((r) => r.id === row.id);
  if (!item) return;
  void router.push({
    name: "invoicing-detail",
    params: { id: String(item.id_fattura) },
  });
}

async function exportCsv(): Promise<void> {
  exporting.value = true;
  try {
    const all = await paymentsApi.listAll(store.query, {
      sort: store.sort,
      sortDir: store.sortDir,
    });
    const head = [
      t("payments.col.invoice"),
      t("payments.col.invoice_date"),
      t("payments.col.customer"),
      t("payments.col.amount"),
      t("payments.col.currency"),
      t("payments.col.due"),
      t("payments.col.closed"),
      t("payments.col.method"),
      t("payments.col.status"),
    ];
    const rows = all.map((r) => [
      r.numero,
      r.data_fattura,
      r.rag_soc,
      r.importo.toFixed(2),
      r.valuta_sigla,
      r.scadenza,
      isOpenRow(r) ? "" : r.data_close,
      methodLabel(r.id_pagam_metodi),
      t(`payments.status.${r.status}`),
    ]);
    downloadCsv(toCsv(head, rows), `payments_${store.view}.csv`);
  } catch (e) {
    toasts.push("error", e instanceof Error ? e.message : String(e));
  } finally {
    exporting.value = false;
  }
}

/** Aplica los filtros recibidos por URL (llegada desde antigüedad de saldos). */
function applyRouteQuery(): void {
  const q = route.query;
  const next = { ...store.filters };
  if (typeof q.statop === "string") next.statop = q.statop as PaymentStatop;
  if (typeof q.scad_dal === "string") next.scad_dal = q.scad_dal;
  if (typeof q.scad_al === "string") next.scad_al = q.scad_al;
  if (q.customer) next.id_anagrafica = Number(q.customer) || null;
  store.filters = next;
  if (q.view === "debit" || q.view === "credit" || q.view === "overdue") {
    store.view = q.view;
  } else if (q.statop === "SC" || q.statop === "10" || q.statop === "30") {
    store.view = "overdue";
  }
}

onMounted(() => {
  applyRouteQuery();
  void store.loadMethods();
  void store.load();
});
</script>

<style scoped>
.pay-page {
  padding: 16px 20px 40px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.pay-toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.pay-filters {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
}
.pay-field {
  max-width: 190px;
  flex: 1 1 150px;
}
.pay-field--wide {
  max-width: 280px;
  flex: 1 1 220px;
}
.pay-summary {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.pay-count {
  font-size: 1.4rem;
  font-weight: 700;
}
/* Columna flex: Vuetify da a .v-alert `flex: 1 1 0%`, que en vertical colapsa su alto y recorta el texto. */
.pay-page > * {
  flex: 0 0 auto;
}
/* Alto acotado: el paginado y el scroll viven dentro del listado, como en el resto de listados. */
.pay-list {
  display: flex;
  flex-direction: column;
  height: clamp(460px, 68vh, 820px);
  position: relative;
}
</style>
