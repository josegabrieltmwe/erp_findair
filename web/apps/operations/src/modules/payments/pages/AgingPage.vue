<template>
  <div class="aging-page">
    <div class="aging-toolbar">
      <v-btn variant="text" icon="mdi-arrow-left" :to="{ name: 'payments' }" />
      <h1 class="text-h6 mb-0">{{ t("payments.aging.title") }}</h1>
      <v-spacer />
      <div class="aging-customer">
        <CustomerPicker
          :model-value="store.customerId"
          :label="t('payments.list.customer')"
          @update:model-value="store.setCustomer"
        />
      </div>
      <v-btn
        variant="text"
        icon="mdi-refresh"
        :title="t('common.refresh')"
        @click="store.load()"
      />
    </div>

    <v-progress-linear v-if="store.loading" indeterminate />
    <v-alert v-if="store.error" type="error" variant="tonal" density="compact">
      {{ t("payments.list.load_failed") }}
    </v-alert>

    <template v-if="store.data">
      <v-row>
        <v-col cols="12" sm="6">
          <v-card variant="tonal" color="primary" class="pa-4 text-center">
            <div class="text-caption mb-1">
              {{ t("payments.aging.total_outstanding") }}
            </div>
            <div class="text-h5">
              {{ moneyEq(store.data.summary.total_outstanding) }}
            </div>
          </v-card>
        </v-col>
        <v-col cols="12" sm="6">
          <v-card variant="tonal" color="error" class="pa-4 text-center">
            <div class="text-caption mb-1">
              {{ t("payments.aging.total_overdue") }}
            </div>
            <div class="text-h5">
              {{ moneyEq(store.data.summary.total_overdue) }}
            </div>
          </v-card>
        </v-col>
      </v-row>

      <v-alert
        v-for="o in store.data.other_currencies ?? []"
        :key="o.currency"
        type="info"
        variant="tonal"
        density="compact"
        class="mb-3"
        data-testid="aging-other-currency"
      >
        {{ t("payments.aging.other_currency") }} {{ o.currency }}:
        {{ t("payments.aging.total_outstanding") }}
        <strong>{{ moneyEq(o.summary.total_outstanding, o.currency) }}</strong>
        · {{ t("payments.aging.total_overdue") }}
        <strong>{{ moneyEq(o.summary.total_overdue, o.currency) }}</strong>
      </v-alert>

      <v-row>
        <v-col v-for="b in bandList" :key="b.key" cols="6" md="3">
          <v-card
            variant="outlined"
            class="pa-4 aging-band"
            :class="{ 'aging-band--empty': !b.count }"
            @click="goToList(b)"
          >
            <div class="text-caption text-medium-emphasis">
              {{ t(`payments.aging.band_${b.key}`) }}
            </div>
            <div class="text-h6 mt-1">{{ money(b.amount) }}</div>
            <div class="text-caption">
              {{ t("payments.aging.count", { count: b.count }) }}
            </div>
          </v-card>
        </v-col>
      </v-row>

      <v-card variant="flat" class="aging-card">
        <div class="aging-card__head">
          <h2 class="text-subtitle-1 mb-0">
            {{ t("payments.aging.by_customer") }}
          </h2>
          <v-spacer />
          <v-text-field
            v-model="search"
            :placeholder="t('payments.aging.search')"
            prepend-inner-icon="mdi-magnify"
            density="compact"
            variant="outlined"
            hide-details
            clearable
            class="aging-search"
            data-testid="aging-search"
          />
          <v-chip
            :variant="onlyOverdue ? 'flat' : 'outlined'"
            :color="onlyOverdue ? 'error' : undefined"
            :prepend-icon="onlyOverdue ? 'mdi-check' : undefined"
            :aria-pressed="onlyOverdue"
            data-testid="aging-only-overdue"
            @click="onlyOverdue = !onlyOverdue"
          >
            {{ t("payments.aging.only_overdue") }}
          </v-chip>
          <v-btn
            v-if="hasFilters"
            variant="text"
            size="small"
            data-testid="aging-clear-filters"
            @click="clearFilters"
          >
            {{ t("payments.aging.clear_filters") }}
          </v-btn>
          <ViewModeToggle v-model="viewMode" />
        </div>
        <v-divider />
        <div class="aging-list">
          <ListingDataView
            :source="listSource"
            :headers="customerHeaders"
            :selected="[]"
            :mode="viewMode"
            :sort-key-map="sortKeyMap"
            :selectable="false"
            @update:mode="viewMode = $event"
            @row-click="onCustomerRow"
          >
            <template #[`cell.rag_soc`]="{ item }">{{
              (item as CustomerListRow).rag_soc
            }}</template>
            <template #[`cell.total`]="{ item }">{{
              money((item as CustomerListRow).total)
            }}</template>
            <template #[`cell.overdue`]="{ item }">
              <span
                :class="{
                  'text-error font-weight-medium':
                    (item as CustomerListRow).overdue > 0,
                }"
                >{{ money((item as CustomerListRow).overdue) }}</span
              >
            </template>
          </ListingDataView>
          <div
            v-if="!filteredRows.length"
            class="aging-empty text-medium-emphasis"
          >
            {{
              rows.length
                ? t("payments.aging.no_match")
                : t("payments.list.empty")
            }}
          </div>
        </div>
      </v-card>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useRouter } from "vue-router";
import { useI18n } from "vue-i18n";
import { formatAmount, formatAmountWithEquivalent } from "@shared/utils/format";
import { useAgingStore } from "../stores/aging.store";
import ListingDataView from "@shared/listing/ListingDataView.vue";
import ViewModeToggle from "@shared/listing/ViewModeToggle.vue";
import { useClientSideListSource } from "@shared/listing/useClientSideListSource";
import { useListViewMode } from "@shared/listing/useListViewMode";
import type { DataTableHeader } from "@shared/listing/types";
import CustomerPicker from "../components/CustomerPicker.vue";
import { agingBandQuery } from "../components/agingBands";
import type { AgingBandKey, AgingCustomerRow } from "../types";

const { t, locale } = useI18n();
const router = useRouter();
const store = useAgingStore();

const BANDS: { key: AgingBandKey }[] = [
  { key: "0_30" },
  { key: "31_60" },
  { key: "61_90" },
  { key: "90_plus" },
];

/** Moneda del informe principal (D5). */
const cur = computed(() => store.data?.currency ?? "EUR");

const bandList = computed(() =>
  BANDS.map((b) => ({
    ...b,
    count: Number(store.data?.bands?.[b.key]?.count ?? 0),
    amount: Number(store.data?.bands?.[b.key]?.amount ?? 0),
  })),
);

const customerHeaders = computed<DataTableHeader[]>(() => [
  { title: t("payments.col.customer"), key: "rag_soc" },
  {
    title: t("payments.aging.col_total"),
    key: "total",
    align: "end",
    numeric: true,
  },
  {
    title: t("payments.aging.col_overdue"),
    key: "overdue",
    align: "end",
    numeric: true,
  },
]);

/** El listado común exige `id`: aquí es el id de la anagrafica. */
type CustomerListRow = AgingCustomerRow & { id: number };

const search = ref("");
const onlyOverdue = ref(false);
const viewMode = useListViewMode("tmwe:payments-aging-view-mode", "paginated");

const rows = computed<CustomerListRow[]>(() =>
  (store.data?.by_customer ?? []).map((c) => ({ ...c, id: c.id_anagrafica })),
);
const filteredRows = computed(() => {
  const q = (search.value ?? "").trim().toLowerCase();
  return rows.value.filter(
    (r) =>
      (!onlyOverdue.value || r.overdue > 0) &&
      (!q ||
        String(r.rag_soc ?? "")
          .toLowerCase()
          .includes(q)),
  );
});
const hasFilters = computed(
  () => !!(search.value ?? "").trim() || onlyOverdue.value,
);
function clearFilters(): void {
  search.value = "";
  onlyOverdue.value = false;
}

const listSource = useClientSideListSource(filteredRows, {
  initialSort: "total",
  initialSortDir: "DESC",
  loading: () => store.loading,
  mode: viewMode,
});
const sortKeyMap: Record<string, string> = {
  rag_soc: "rag_soc",
  total: "total",
  overdue: "overdue",
};

/** Totales de las tarjetas (y de las otras monedas): importe real y, con moneda de visualización elegida, su equivalencia. */
function moneyEq(v: number | string, currency?: string): string {
  return formatAmountWithEquivalent(v, currency ?? cur.value, locale.value);
}

function money(v: number | string, currency?: string): string {
  return formatAmount(v, currency ?? cur.value, locale.value);
}

/** Abre el listado de cuotas abiertas del tramo (mismo criterio que el informe). */
function goToList(band: { key: AgingBandKey }): void {
  const query: Record<string, string> = {
    statop: "O",
    view: "credit",
    ...agingBandQuery(band.key),
  };
  if (store.customerId) query.customer = String(store.customerId);
  void router.push({ name: "payments", query });
}

function onCustomerRow(row: { id: number }): void {
  const c = rows.value.find((r) => r.id === row.id);
  if (c) goToCustomer(c);
}

function goToCustomer(c: AgingCustomerRow): void {
  void router.push({
    name: "payments",
    query: { customer: String(c.id_anagrafica), statop: "O", view: "credit" },
  });
}

onMounted(() => void store.load());
</script>

<style scoped>
.aging-page {
  padding: 16px 20px 40px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.aging-toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.aging-customer {
  min-width: 260px;
}
/* Columna flex: Vuetify da a .v-alert `flex: 1 1 0%`, que en vertical colapsa su alto y recorta el texto. */
.aging-page > * {
  flex: 0 0 auto;
}
.aging-band {
  cursor: pointer;
}
.aging-band--empty {
  opacity: 0.6;
}
.aging-card {
  border-radius: 14px;
  background: rgb(var(--v-theme-surface));
  border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  overflow: hidden;
}
.aging-card__head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
  padding: 12px 16px;
}
.aging-search {
  max-width: 280px;
  min-width: 200px;
}
/* Alto acotado: el scroll y el paginado viven dentro del listado, como en el resto de listados. */
.aging-list {
  display: flex;
  flex-direction: column;
  height: clamp(420px, 62vh, 760px);
  position: relative;
}
.aging-empty {
  padding: 16px;
  text-align: center;
}
</style>
