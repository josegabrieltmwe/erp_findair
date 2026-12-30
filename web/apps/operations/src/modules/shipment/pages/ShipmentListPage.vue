<template>
  <!--
    Dashboard layout: fixed top bar + collapsible sidebar + main content.
    See frontend/shared/listing/DashboardShell.vue for the grid layout.
  -->
  <div class="shipment-v2" :data-theme="ui.v2Theme">
    <DashboardShell storage-key="tmwe:sidebar:operations" hide-platform-nav>
      <template #topbar-title>
        <button
          type="button"
          class="topbar-iconbtn dsh-brand-btn"
          :title="t('listing.shipment.title_back')"
          @click="onTitleClick"
        >
          <v-icon icon="mdi-package-variant-closed" size="18" />
        </button>
        <div class="hblock">
          <div class="topbar-shipnum">{{ t("listing.shipment.title") }}</div>
          <div class="topbar-hmeta">
            {{ t("listing.total", { count: totalFormatted }) }}{{ pageInfo }}
          </div>
        </div>
      </template>

      <template #topbar-actions>
        <!-- Date range in the topbar. Column filters (client, service,
             country, status) are applied by clicking values in the rows
             (click-to-filter). -->
        <v-menu :close-on-content-click="false" location="bottom end">
          <template #activator="{ props: menuProps }">
            <button
              type="button"
              class="topbar-iconbtn"
              :class="{
                'topbar-iconbtn--active': state.date_from || state.date_to,
              }"
              :title="t('listing.date_range')"
              v-bind="menuProps"
            >
              <v-icon icon="mdi-calendar-range" size="18" />
            </button>
          </template>
          <div class="topbar-datepop card-tmwe">
            <div class="date-presets">
              <v-btn size="x-small" variant="tonal" @click="setDatePreset(1)">{{
                t("filters.period.today")
              }}</v-btn>
              <v-btn size="x-small" variant="text" @click="setDatePreset(7)">{{
                t("filters.period.days", { n: 7 })
              }}</v-btn>
              <v-btn size="x-small" variant="text" @click="setDatePreset(30)">{{
                t("filters.period.days", { n: 30 })
              }}</v-btn>
            </div>
            <v-text-field
              v-model="state.date_from"
              :label="t('filters.fields.from')"
              type="date"
              density="compact"
              variant="outlined"
              hide-details
              clearable
              @update:model-value="onFilterChange"
            />
            <v-text-field
              v-model="state.date_to"
              :label="t('filters.fields.to')"
              type="date"
              density="compact"
              variant="outlined"
              hide-details
              clearable
              @update:model-value="onFilterChange"
            />
          </div>
        </v-menu>
        <ListingQueueSelector
          :groups="shipmentQueues"
          :model-value="state.type"
          all-key="all"
          :all-label="t('listing.queue.all')"
          label-key-prefix="home.kpi.tile"
          desc-key-prefix="listing.queue.desc"
          :counts="queueCounts"
          :active-count="activeQueueCount"
          @select="onKpiSelect"
        />
        <ListingWorkViewSelector
          v-model="workViewId"
          :views="SHIPMENT_WORK_VIEWS"
          :label="t('listing.work_view.label')"
        />
        <ViewModeToggle v-model="viewMode" />
        <ShipmentExportMenu
          :selected-ids="selectedIds"
          :params="exportParams"
          type="express"
        />
        <button
          type="button"
          class="topbar-iconbtn"
          :title="t('listing.shipment.recharge_title')"
          @click="openRecharge"
        >
          <v-icon icon="mdi-cash-clock" size="18" />
        </button>
        <button
          type="button"
          class="topbar-iconbtn"
          :title="loading ? t('platform.loading') : t('common.refresh')"
          :disabled="loading"
          @click="onRefresh"
        >
          <v-icon icon="mdi-refresh" size="18" />
        </button>
      </template>

      <template #sidebar="{ collapsed }">
        <!-- Menú universal (el mismo de #/home y del detalle), sustituye a
             PlatformSidebar vía `hide-platform-nav`. El rail de KPIs va debajo. -->
        <OperationsNav :collapsed="collapsed" />

        <ListingKpiStrip
          :tiles="kpiTiles"
          :active="state.type"
          direction="column"
          :rail="collapsed"
          @select="onKpiSelect"
        />
      </template>

      <ShipmentFilterPanel v-model="filterPanelOpen" />

      <!-- Active filters — removable chips for everything applied via
             click-to-filter (client, service, country, status) plus the
             home-tile deep-link, if any. Hidden when nothing is active. -->
      <ActiveFilterChips
        :filters="activeFilters"
        :advanced-label="t('listing.advanced_filters')"
        :advanced-title="
          advancedFilterCount > 0
            ? t('listing.advanced_active', { count: advancedFilterCount })
            : t('listing.advanced_open')
        "
        :advanced-count="advancedFilterCount"
        @remove="removeFilter"
        @clear="clearAllFilters"
        @advanced="filterPanelOpen = true"
      />

      <!-- Loading state -->
      <v-skeleton-loader
        v-if="loading && rows.length === 0"
        type="table-tbody"
      />

      <!-- Error -->
      <v-alert
        v-else-if="error"
        type="error"
        border="start"
        prominent
        class="mb-2"
        icon="mdi-alert-circle"
      >
        <div class="d-flex align-center flex-wrap ga-3">
          <span>{{ error }}</span>
          <v-spacer />
          <v-btn
            size="small"
            variant="tonal"
            prepend-icon="mdi-refresh"
            :loading="loading"
            @click="store.fetchPage()"
          >
            {{ t("listing.error.retry") }}
          </v-btn>
        </div>
      </v-alert>

      <!-- Empty -->
      <section
        v-else-if="!loading && rows.length === 0"
        class="card-tmwe empty-card"
      >
        <EmptyState
          icon="mdi-package-variant-closed-remove"
          :title="t('listing.shipment.empty_title')"
          :text="t('listing.empty_text')"
        />
      </section>

      <!-- Data table — shared shared/listing/ListingDataView handles
             both paginated and infinite (auto-fetch) modes, plus the
             view-mode toggle. Slot names (cell.*) match column keys. -->
      <ListingDataView
        v-else
        :source="dataSource"
        :headers="headers"
        :selected="selected"
        :mode="viewMode"
        :sort-key-map="SORT_KEY_MAP"
        :active-row-id="viewId"
        @update:selected="(v) => (selected = v as ShipmentListRow[])"
        @update:mode="(v) => (viewMode = v)"
        @row-click="(row) => openShipment((row as ShipmentListRow).id)"
      >
        <template #bulk-actions="{ selectedIds: ids }">
          <v-menu location="bottom start">
            <template #activator="{ props: menuProps }">
              <v-btn
                v-bind="menuProps"
                variant="text"
                prepend-icon="mdi-lightning-bolt-outline"
                append-icon="mdi-menu-down"
                :loading="bulkBusy || bulkRun.busy.value"
                data-testid="bulk-actions-menu"
              >
                {{ t("listing.bulk.actions", { count: ids.length }) }}
              </v-btn>
            </template>
            <v-list density="compact" min-width="260">
              <v-list-item
                v-for="a in availableBulkActions"
                :key="a"
                :prepend-icon="BULK_ACTION_META[a].icon"
                :title="t(`listing.bulk.act.${a}`)"
                :data-testid="`bulk-${a}`"
                @click="runBulkAction(a)"
              />
            </v-list>
          </v-menu>
        </template>

        <!-- Solo el número: "abrir en modern" vive en la columna de acciones,
             no duplicado aquí. -->
        <template #cell.id="{ item }">
          <!-- Alerta naranja: faltan datos para poder facturarla, así que no se puede marcar como controlada.
               El API marca la fila (`incomplete` + `missing`); el tooltip dice qué falta. -->
          <IncompleteShipmentAlert
            v-if="isIncompleteRow(item as ShipmentListRow)"
            :title="t('listing.incomplete.title')"
            :detail="missingDetail((item as ShipmentListRow).missing, t)"
            :hint="t('listing.incomplete.hint')"
          />
          <span class="font-mono">{{ (item as ShipmentListRow).id }}</span>
        </template>
        <template #cell.cliente="{ item }">
          <div class="text-body-2 client-cell">
            <!-- Filtra por `id_cliente` (indexado, ~15 ms), NO por el nombre
                 vía `search`: esa búsqueda libre hace LIKE '%…%' sobre 3 tablas
                 y tardaba hasta 23 s para el mismo resultado. -->
            <div class="client-cell__name">
              <SelfRegisteredBadge
                :mark="(item as ShipmentListRow).self_registration"
              />
              <button
                v-if="(item as ShipmentListRow).cliente"
                type="button"
                class="filterable font-weight-medium text-truncate"
                style="max-width: 260px"
                :title="t('filters.click.by_client')"
                @click.stop="filterByClient(item as ShipmentListRow)"
              >
                {{ (item as ShipmentListRow).cliente }}
              </button>
              <span v-else class="text-medium-emphasis">—</span>
            </div>
            <button
              v-if="
                (item as ShipmentListRow).servizio &&
                (item as ShipmentListRow).service_id
              "
              type="button"
              class="filterable text-caption text-medium-emphasis"
              :title="t('filters.shipment.click.by_service')"
              @click.stop="filterByService(item as ShipmentListRow)"
            >
              {{ (item as ShipmentListRow).servizio }}
            </button>
            <span
              v-else-if="(item as ShipmentListRow).servizio"
              class="d-block text-caption text-medium-emphasis"
              >{{ (item as ShipmentListRow).servizio }}</span
            >
          </div>
        </template>
        <template #cell.awb="{ item }">
          <span
            v-if="(item as ShipmentListRow).awb"
            class="font-mono text-body-2"
            >{{ (item as ShipmentListRow).awb }}</span
          >
          <span v-else class="text-medium-emphasis">—</span>
        </template>
        <template #cell.origin="{ item }">
          <div class="dest-cell">
            <button
              type="button"
              class="filterable dest-flag-btn"
              :title="
                (item as ShipmentListRow).origin.country
                  ? t('filters.click.origin_country', {
                      v: (item as ShipmentListRow).origin.country,
                    })
                  : ''
              "
              :disabled="!(item as ShipmentListRow).origin.country"
              @click.stop="
                setLaneFilter('P', (item as ShipmentListRow).origin.country)
              "
            >
              <CountryFlag
                :iso="(item as ShipmentListRow).origin.country"
                :size="18"
              />
            </button>
            <div class="dest-text">
              <div class="text-body-2 text-truncate" style="max-width: 150px">
                {{
                  (item as ShipmentListRow).origin.name ||
                  (item as ShipmentListRow).origin.city ||
                  "—"
                }}
              </div>
              <!-- Solo la ciudad: el país ya lo comunica la bandera de la
                   izquierda, repetir el ISO aquí era ruido. -->
              <div class="text-caption text-medium-emphasis">
                {{ (item as ShipmentListRow).origin.city || "" }}
              </div>
            </div>
          </div>
        </template>
        <template #cell.destination="{ item }">
          <div class="dest-cell">
            <button
              type="button"
              class="filterable dest-flag-btn"
              :title="
                (item as ShipmentListRow).destination.country
                  ? t('filters.click.dest_country', {
                      v: (item as ShipmentListRow).destination.country,
                    })
                  : ''
              "
              :disabled="!(item as ShipmentListRow).destination.country"
              @click.stop="
                setLaneFilter(
                  'D',
                  (item as ShipmentListRow).destination.country,
                )
              "
            >
              <CountryFlag
                :iso="(item as ShipmentListRow).destination.country"
                :size="18"
              />
            </button>
            <div class="dest-text">
              <div class="text-body-2 text-truncate" style="max-width: 150px">
                {{ (item as ShipmentListRow).destination.name || "—" }}
              </div>
              <!-- Solo la ciudad: el país lo comunica la bandera. -->
              <div class="text-caption text-medium-emphasis">
                {{ (item as ShipmentListRow).destination.city || "" }}
              </div>
            </div>
          </div>
        </template>
        <template #cell.created="{ item }">
          <button
            type="button"
            class="filterable text-body-2"
            :title="
              (item as ShipmentListRow).dates.created
                ? t('filters.click.by_day', {
                    v: dayOf((item as ShipmentListRow).dates.created),
                  })
                : ''
            "
            :disabled="!(item as ShipmentListRow).dates.created"
            @click.stop="filterByDay((item as ShipmentListRow).dates.created)"
          >
            {{ dayOf((item as ShipmentListRow).dates.created) || "—" }}
          </button>
        </template>
        <template #cell.status="{ item }">
          <v-chip
            v-for="b in statusBadges(item as ShipmentListRow)"
            :key="b.label"
            :color="b.color"
            size="x-small"
            variant="tonal"
            class="me-1"
          >
            {{ b.label }}
          </v-chip>
        </template>
        <template #cell.carrier="{ item }">
          <span class="text-body-2">{{
            (item as ShipmentListRow).supplier?.name || "—"
          }}</span>
        </template>
        <template #cell.notes="{ item }">
          <div
            class="note-cell text-caption"
            :title="rowNotes(item as ShipmentListRow)"
          >
            {{ rowNotes(item as ShipmentListRow) || "—" }}
          </div>
        </template>
        <template #cell.cost="{ item }">
          <span
            class="text-body-2"
            :title="t('listing.shipment.headers.cost_hint')"
            >{{
              (item as ShipmentListRow).cost?.amount
                ? formatAmount(
                    (item as ShipmentListRow).cost!.amount,
                    undefined,
                    locale,
                  )
                : "—"
            }}</span
          >
        </template>
        <template #cell.pickup="{ item }">
          <span class="text-body-2">{{
            pickupSummary(item as ShipmentListRow) || "—"
          }}</span>
        </template>
        <template #cell.pickup_note="{ item }">
          <div
            class="note-cell text-caption"
            :title="(item as ShipmentListRow).pickup?.note"
          >
            {{ (item as ShipmentListRow).pickup?.note || "—" }}
          </div>
        </template>
        <template #cell.packages="{ item }">
          <span class="text-body-2">{{
            (item as ShipmentListRow).packages || 0
          }}</span>
        </template>
        <template #cell.weight="{ item }">
          <span class="text-body-2"
            >{{ rowWeight(item as ShipmentListRow).toFixed(1) }} kg</span
          >
        </template>
        <template #cell.actions="{ item }">
          <div class="d-inline-flex align-center">
            <v-btn
              icon="mdi-radar"
              size="x-small"
              variant="text"
              :loading="trackingId === (item as ShipmentListRow).id"
              :title="t('listing.launch_tracking')"
              @click.stop="onLaunchTracking((item as ShipmentListRow).id)"
            />
            <v-btn
              icon="mdi-eye-outline"
              size="x-small"
              variant="text"
              :title="t('listing.open_modern')"
              @click.stop="openShipment((item as ShipmentListRow).id)"
            />
          </div>
        </template>
      </ListingDataView>
    </DashboardShell>

    <ShipmentDetailOverlay
      :model-value="drawerOpen"
      :view-id="viewId"
      @update:model-value="setDrawerOpen"
    />

    <BulkForceDeleteDialog
      v-model="forceDeleteDialogOpen"
      :count="selectedIds.length"
      @pick="onForceDeletePicked"
    />

    <BulkAddSupplementDialog
      v-model="addSupplementDialogOpen"
      :count="selectedIds.length"
      @pick="onSupplementPicked"
    />

    <SendAwbEmailDialog
      v-model="sendAwbEmailDialogOpen"
      :count="selectedIds.length"
      @pick="onSendAwbEmailPicked"
    />

    <SendAwbEmailDialog
      v-model="sendLdvEmailDialogOpen"
      doc-type="ldv"
      :count="selectedIds.length"
      @pick="onSendLdvEmailPicked"
    />

    <SendLdvMittenteDialog
      v-model="sendLdvDialogOpen"
      :ids="ldvIds"
      @sent="onLdvSent"
    />

    <CreatePreseDialog
      v-model="createPreseDialogOpen"
      :candidates="preseCandidates"
      @changed="onPreseChanged"
      @send-ldv="onPreseSendLdv"
    />
  </div>
</template>

<script setup lang="ts">
import {
  setCopilotSelection,
  useCopilotRefresh,
} from "@shared/platform/copilotDock";
import { detailHref as spaDetailHref } from "@shared/platform/navTargets";
import EmptyState from "@shared/ui/EmptyState.vue";
import { computed, onBeforeUnmount, onDeactivated, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { formatAmount } from "@shared/utils/format";
import { filterOptionalColumns } from "@shared/listing/optionalColumns";
import { useDisplay } from "vuetify";
import { useRouter, useRoute } from "vue-router";
import { storeToRefs } from "pinia";
import {
  shipmentService,
  shipmentListService,
  type ShipmentListRow,
  type ShipmentListQuery,
} from "@shipment/services/shipment.service";
import { codChipColor } from "../../cod_assegni/reconciliation.logic";
import { createKpiCounter } from "@shared/listing/kpiCounter";
import { useListEntry } from "@shared/listing/useListEntry";
import { filterOptionLabel } from "@shared/listing/filterOptions";
import { SHIPMENT_FILTER_OPTIONS } from "@shipment/listing/shipment-filter-options";
import {
  useShipmentListStore,
  parseShipmentListQuery,
  serializeShipmentListQuery,
  buildShipmentListQuery,
  shipmentActiveFilterCount,
  shipmentResetFilters,
} from "@shipment/stores/shipment_list.store";
import { anagraficaService } from "@shipment/services/anagrafica.service";
import { useToastStore } from "@shipment/stores/toast.store";
import { useUiStore } from "@shipment/stores/ui.store";
import ShipmentFilterPanel from "@shipment/components/shipment/ShipmentFilterPanel.vue";
import ShipmentExportMenu from "@shipment/components/shipment/ShipmentExportMenu.vue";
import ShipmentDetailOverlay from "@shipment/components/shipment/ShipmentDetailOverlay.vue";
import BulkForceDeleteDialog from "@shipment/components/shipment/listing/BulkForceDeleteDialog.vue";
import BulkAddSupplementDialog from "@shipment/components/shipment/listing/BulkAddSupplementDialog.vue";
import SendAwbEmailDialog from "@shipment/components/shipment/listing/SendAwbEmailDialog.vue";
import SendLdvMittenteDialog from "@shipment/components/shipment/listing/SendLdvMittenteDialog.vue";
import CreatePreseDialog from "@shipment/components/shipment/listing/CreatePreseDialog.vue";
import { labelShareService } from "@shipment/services/label_share.service";
import DashboardShell from "@shared/listing/DashboardShell.vue";
import OperationsNav from "@shared/platform/OperationsNav.vue";
import ListingDataView from "@shared/listing/ListingDataView.vue";
import IncompleteShipmentAlert from "@shared/listing/IncompleteShipmentAlert.vue";
import SelfRegisteredBadge from "@shared/listing/SelfRegisteredBadge.vue";
import {
  incompleteSkipText,
  INCOMPLETE_SKIP_REASON,
  isIncompleteRow,
  missingDetail,
} from "@shared/listing/incompleteShipment";
import CountryFlag from "@shared/listing/CountryFlag.vue";
import ActiveFilterChips from "@shared/listing/ActiveFilterChips.vue";
import ViewModeToggle from "@shared/listing/ViewModeToggle.vue";
import ListingWorkViewSelector from "@shared/listing/ListingWorkViewSelector.vue";
import { useVisibilityRefresh } from "@shared/listing/useVisibilityRefresh";
import ListingQueueSelector from "@shared/listing/ListingQueueSelector.vue";
import { queuesForPage } from "@shared/listing/queueCatalog";
import { HOME_KPI_CATALOG } from "@shared/dashboard/home_kpi_catalog";
import { fetchKpiCounts } from "@shared/dashboard/home_kpi.service";
import { useBulkRun } from "@shared/listing/useBulkRun";
import { useNavRole } from "@shared/platform/useNavRole";
import { sanitizeBulkIds } from "@shared/listing/bulkRun";
import { useConfirmStore } from "@shared/anagrafiche/stores/confirm.store";
import {
  headersForWorkView,
  resolveWorkView,
} from "@shared/listing/work-views";
import ListingKpiStrip from "@shared/listing/ListingKpiStrip.vue";
import type { KpiTileDescriptor } from "@shared/listing/ListingKpiStrip.vue";
import type { ActiveFilter } from "@shared/listing/types";
import {
  findKpiForListing,
  kpiGroupLabel,
  kpiLabel,
} from "@shared/dashboard/home_kpi_catalog";
import {
  loadListContext,
  clearListContext,
  restoreListScroll,
} from "@shared/listing/useListContext";
import { useListViewMode } from "@shared/listing/useListViewMode";
import type { ListSource, DataTableHeader } from "@shared/listing/types";
import {
  SHIPMENT_WORK_VIEWS,
  shipmentDefaultWorkView,
  DEFAULT_SHIPMENT_QUEUE,
  actionLeavesQueue,
  shipmentBulkActionsFor,
  type ShipmentBulkActionId,
} from "@shipment/listing/shipment-work-views";

const { t, te, locale } = useI18n();
const router = useRouter();
const route = useRoute();
const store = useShipmentListStore();
const ui = useUiStore();
const { state, rows, total, loading, error } = storeToRefs(store);

/**
 * View mode shared with the cargo SPA via a single localStorage key, so the
 * user's preference (Pages vs Scroll) carries across both lists.
 */
const viewMode = useListViewMode("tmwe:list-view-mode", "paginated");

const dataSource = computed<ListSource<ShipmentListRow>>(() => ({
  total: total.value,
  rows: rows.value,
  loading: loading.value,
  error: error.value,
  page: state.value.page,
  perPage: state.value.per_page,
  sort: state.value.sort,
  sortDir: state.value.sort_dir,
  loadPage: store.loadPage,
  loadMore: store.loadMore,
  refresh: store.refresh,
  setSort: store.setSort,
  setPerPage: store.setPerPage,
}));

/** Title click — scroll table back to top (single-page list, no other navigation). */
function onTitleClick(): void {
  state.value.page = 1;
  void store.fetchPage();
}

/**
 * KPI tiles for the express dashboard. Tile keys MUST match
 * `ShipmentListUrlState['type']` so clicking applies that filter.
 * Inactive tiles show '—' for now; a dedicated count endpoint can
 * populate them without changing this UI in a future fase.
 */
/**
 * Contadores de los KPI que NO son el activo. Antes mostraban siempre "—"
 * (un rail donde 3 de 4 cifras son em-dash no informa). Se piden en paralelo
 * con `count_only=1` (sin filas ni consulta de ids; un API que aún no lo
 * conoce lo ignora y `per_page=1` mantiene la respuesta mínima): solo
 * interesa `pagination.total`.
 *
 * Deliberadamente NO pasa por el store: éste comparte un único
 * AbortController con el listado, y pedir los KPIs por ahí cancelaría la
 * página que el operador está viendo. `createKpiCounter` lleva el suyo y
 * deduplica por clave de filtro.
 */
const KPI_KEYS = ["in_transit", "cod_pending", "pickup_status"] as const;

const kpi = createKpiCounter({
  keys: KPI_KEYS,
  fetchTotal: async (key, signal) => {
    const query: ShipmentListQuery & { count_only: 1 } = {
      ...buildShipmentListQuery(state.value),
      type: key,
      page: 1,
      per_page: 1,
      count_only: 1,
    };
    const r = await shipmentListService.fetch(query, { signal });
    return r.pagination?.total ?? 0;
  },
});
const kpiCounts = kpi.counts;

/** Filtro que cuentan los KPI: sin paginación, orden ni tile (`type`). */
function kpiFilterKey(): string {
  const { page, per_page, sort, sort_dir, type, ...filters } =
    buildShipmentListQuery(state.value);
  return JSON.stringify(filters);
}

function refreshKpiCounts(): Promise<void> {
  void refreshQueueCounts();
  return kpi.refresh(kpiFilterKey());
}

/**
 * Filas de cada cola del selector: los mismos contadores de la home (`/api_courier_kpis`), así que el
 * número del selector y el de la home no divergen. Un fallo deja la cifra en blanco (no bloquea la lista).
 */
const queueCounts = ref<Record<string, number>>({});
let queueCountsAbort: AbortController | null = null;
async function refreshQueueCounts(): Promise<void> {
  queueCountsAbort?.abort();
  const ctl = new AbortController();
  queueCountsAbort = ctl;
  try {
    const counts = await fetchKpiCounts("/api_courier_kpis", {
      basePath: window.__TMWE_NAV__?.basePath ?? "/bff/v1",
      signal: ctl.signal,
      onPartial: (partial) => {
        if (queueCountsAbort === ctl)
          queueCounts.value = { ...queueCounts.value, ...partial };
      },
    });
    if (queueCountsAbort === ctl)
      queueCounts.value = { ...queueCounts.value, ...counts };
  } catch {
    /* sin cifra: el selector sigue funcionando */
  }
}
/** Cifra viva de la cola activa: el total de la lista cuando el `type` es una cola del selector. */
const activeQueueCount = computed<number | null>(() =>
  shipmentQueues.some((g) => g.items.some((i) => i.key === state.value.type))
    ? total.value
    : null,
);

/**
 * Peso de la fila: tasado, si no real, si no declarado. Con `||` y no `??`:
 * el API manda 0 (no null) cuando falta un peso, y `??` no saltaba al
 * siguiente. `weight.declared` lo añade el API; el tipo de
 * ShipmentListRow aún no lo recoge.
 */
function rowWeight(row: ShipmentListRow): number {
  const w = row.weight as ShipmentListRow["weight"] & { declared?: number };
  // Number() por campo: si llegara como cadena ("0.00") sería truthy.
  return Number(w?.charged) || Number(w?.real) || Number(w?.declared) || 0;
}

/** Cifra del tile: la del listado si es el tipo activo, si no la cacheada. */
function kpiValue(key: string): number | string {
  if (state.value.type === key) return total.value;
  return kpiCounts.value[key] ?? "—";
}

const kpiTiles = computed<KpiTileDescriptor[]>(() => [
  {
    key: "all",
    icon: "mdi-format-list-bulleted",
    caption: t("listing.shipment.kpi.all"),
    value: total.value,
  },
  {
    key: "in_transit",
    icon: "mdi-truck-fast",
    caption: t("listing.shipment.kpi.in_transit"),
    value: kpiValue("in_transit"),
    sub: t("listing.shipment.kpi.in_transit_sub"),
    variant: "success",
  },
  {
    key: "cod_pending",
    icon: "mdi-cash-clock",
    caption: t("listing.shipment.kpi.cod_pending"),
    value: kpiValue("cod_pending"),
    sub: t("listing.shipment.kpi.cod_pending_sub"),
    variant: "warning",
  },
  {
    key: "pickup_status",
    icon: "mdi-package-up",
    caption: t("listing.shipment.kpi.pickup_status"),
    value: kpiValue("pickup_status"),
    sub: t("listing.shipment.kpi.pickup_status_sub"),
  },
]);

function onKpiSelect(key: string): void {
  if (key === state.value.type) return;
  // The store's `normalisedType` will keep us safe if some unknown key
  // arrives — it falls back to `all`. So we don't need a hardcoded
  // whitelist here.
  store.applyState({ type: key, kpi: "", page: 1 });
  void store.fetchPage();
}

function onRefresh(): void {
  void store.fetchPage();
}

/**
 * Symbolic header keys for slot rendering. Sort fields are mapped via
 * SORT_KEY_MAP. Backend whitelist: Shipments_List_Request_Handler::ALLOWED_SORT_FIELDS.
 */
const allHeaders = computed<DataTableHeader[]>(() => [
  { title: t("listing.headers.id"), key: "id", width: 130 },
  { title: t("listing.headers.client"), key: "cliente" },
  { title: t("listing.shipment.headers.awb_tracking"), key: "awb", width: 190 },
  { title: t("listing.headers.origin"), key: "origin", width: 180 },
  { title: t("listing.headers.destination"), key: "destination", width: 180 },
  { title: t("listing.headers.created"), key: "created", width: 130 },
  {
    title: t("listing.shipment.headers.carrier"),
    key: "carrier",
    width: 140,
    sortable: false,
  },
  {
    title: t("listing.shipment.headers.notes"),
    key: "notes",
    width: 200,
    sortable: false,
  },
  {
    title: t("listing.shipment.headers.cost"),
    key: "cost",
    width: 110,
    align: "end",
    sortable: false,
  },
  {
    title: t("listing.shipment.headers.pickup"),
    key: "pickup",
    width: 150,
    sortable: false,
  },
  {
    title: t("listing.shipment.headers.pickup_note"),
    key: "pickup_note",
    width: 220,
    sortable: false,
  },
  {
    title: t("listing.headers.packages"),
    key: "packages",
    width: 100,
    align: "end",
  },
  {
    title: t("listing.headers.weight"),
    key: "weight",
    width: 100,
    align: "end",
  },
  {
    title: t("listing.headers.status"),
    key: "status",
    width: 220,
    sortable: false,
  },
  { title: "", key: "actions", width: 60, sortable: false },
]);

function rowNotes(row: ShipmentListRow): string {
  return [row.note, row.note_operative].filter(Boolean).join(" · ");
}

const PICKUP_STATE_KEYS: Record<string, string> = {
  N: "new",
  W: "in_progress",
  F: "finished",
  C: "cancelled",
  T: "transferred",
};
function pickupSummary(row: ShipmentListRow): string {
  const state = PICKUP_STATE_KEYS[row.pickup?.stato ?? ""];
  return [state ? t(`enums.presa_stato.${state}`) : "", row.pickup?.numero]
    .filter(Boolean)
    .join(" · ");
}

const activeWorkView = computed(() =>
  resolveWorkView(
    SHIPMENT_WORK_VIEWS,
    route.query.work_view,
    state.value.type,
    shipmentDefaultWorkView(state.value.type),
  ),
);

const workViewId = computed({
  get: () => activeWorkView.value.id,
  set: (value: string) => {
    const resolved = resolveWorkView(
      SHIPMENT_WORK_VIEWS,
      value,
      state.value.type,
      shipmentDefaultWorkView(state.value.type),
    );
    void router.replace({
      query: { ...route.query, work_view: resolved.id },
    });
  },
});

// El API solo manda coste y transportista a quien puede verlos: de ahí se sabe si mostrar esas columnas.
const staffRows = computed(() =>
  (rows.value as ShipmentListRow[]).some((row) => row.cost !== undefined),
);
const { mdAndDown } = useDisplay();
const headers = computed<DataTableHeader[]>(() =>
  filterOptionalColumns(
    headersForWorkView(allHeaders.value, activeWorkView.value),
    {
      staffOnly: ["carrier", "notes", "cost", "pickup_note"],
      staff: staffRows.value,
      secondary: ["carrier", "notes", "cost"],
      // La vista «Standard» es la que más columnas tiene: en las de trabajo son lo que se viene a ver.
      narrow: mdAndDown.value && activeWorkView.value.id === "standard",
    },
  ),
);

/**
 * Origin/destination sort by their country (spi/spi2.id_paese_iso). The JOIN
 * is pulled into the ORDER BY by Smart_Query_Builder::get_sort_required_joins.
 */
const SORT_KEY_MAP: Record<string, NonNullable<typeof state.value.sort>> = {
  id: "sp.id",
  cliente: "ang.rag_soc",
  awb: "sp.AWB_forn",
  origin: "spi.id_paese_iso",
  destination: "spi2.id_paese_iso",
  created: "sp.data_sped1",
  packages: "sp.colli",
  weight: "sp.peso_tassato",
};

const totalFormatted = computed(() =>
  new Intl.NumberFormat(locale.value).format(total.value),
);

/** «· Página X de Y» junto al total; solo en modo paginado (el infinito no tiene páginas). */
const pageInfo = computed(() => {
  if (viewMode.value !== "paginated" || total.value === 0) return "";
  const pages = Math.max(
    1,
    Math.ceil(total.value / Math.max(1, state.value.per_page)),
  );
  return ` · ${t("common.page")} ${state.value.page} ${t("common.of")} ${new Intl.NumberFormat(locale.value).format(pages)}`;
});

/**
 * If we arrived via a home-tile deep-link (e.g. `?type=dacontr`), look
 * up the catalog descriptor so the chip can show the same label/icon/
 * variant the home tile used. Returns null for plain macro types
 * (`all`, `in_transit`, …) — the strip already highlights those.
 */
const activeHomeKpi = computed(() =>
  findKpiForListing("shipment-list", state.value.type, state.value.kpi),
);

/* ------------------------------------------------------------ click-to-filter
 * Filters are applied by clicking a value inside a row. Each clickable maps
 * to a store field; `setFilter` writes it and reloads page 1. The active set
 * is surfaced as removable chips (ActiveFilterChips) above the table.
 *
 * Only fields the row actually carries are wired: client and service filter by
 * id (`id_cliente`, `id_servizio`), and destination filters via `country_iso`.
 * The free-text `search` does not look at the service name.
 */
// `country_iso` is handled separately (it pairs with location_type to show
// origin/dest), so it's not in the generic column-filter loop.
const COLUMN_FILTER_FIELDS = ["search"] as const;
type ColumnFilterField = (typeof COLUMN_FILTER_FIELDS)[number];

const FILTER_GROUP_KEY: Record<ColumnFilterField, string> = {
  search: "filters.group.search",
};

/** ISO hint per field so the country chip can render a flag (set on click). */
const flagHints = ref<Record<string, string>>({});

function setFilter(
  field: ColumnFilterField,
  value: string,
  _group: string,
  iso?: string,
): void {
  const v = (value ?? "").trim();
  if (!v) return;
  store.applyState({ [field]: v, page: 1 });
  void store.fetchPage();
  if (iso) flagHints.value[field] = iso;
}

/**
 * "Ver todo de este cliente". Filtra por `id_cliente`, que es una columna
 * indexada: ~15 ms frente a los hasta 23 s del `search` de texto libre, que
 * hace `LIKE '%nombre%'` sobre AWB, referencia, ambas direcciones y la
 * anagrafica, arrastrando tres JOIN (dos de ellos con subconsulta MAX()).
 *
 * Si la fila no trae id (dato antiguo, cliente borrado) se recurre al nombre
 * para no dejar el clic muerto.
 */
function filterByClient(row: ShipmentListRow): void {
  if (row.id_cliente) {
    store.applyState({
      id_cliente: String(row.id_cliente),
      search: "",
      page: 1,
    });
    clientNameHints.value[String(row.id_cliente)] = row.cliente;
    void store.fetchPage();
    return;
  }
  setFilter("search", row.cliente, "Client");
}

/** Nombre del servicio por id, para el chip del filtro. */
const serviceNameHints = ref<Record<string, string>>({});

function filterByService(row: ShipmentListRow): void {
  const id = String(row.service_id);
  serviceNameHints.value[id] = row.servizio;
  store.applyState({ id_servizio: id, page: 1 });
  void store.fetchPage();
}

/**
 * Nombre legible por id de cliente, para que el chip de filtro activo muestre
 * "Cliente: OHB Italia SPA" en vez del id crudo.
 */
const clientNameHints = ref<Record<string, string>>({});

/**
 * Cuando `id_cliente` llega por URL (enlace desde la ficha del cliente, el
 * chat, un favorito…) nadie hizo clic en una fila, así que no hay nombre en
 * `clientNameHints` y el chip enseñaba el id crudo. Se resuelve el nombre
 * (rag_soc): primero de las filas ya cargadas (todas son de ese cliente) y,
 * si no hay filas o aún no han llegado, con una consulta puntual a la anagrafica.
 * Si falla, el chip conserva el id: nunca bloquea el listado.
 */
const clientNameRequested = new Set<string>();
watch(
  () => state.value.id_cliente,
  async (raw) => {
    const id = String(raw ?? "");
    if (!id || clientNameHints.value[id] || clientNameRequested.has(id)) return;
    const fromRow = store.rows.find(
      (r) => String(r.id_cliente) === id,
    )?.cliente;
    if (fromRow) {
      clientNameHints.value[id] = fromRow;
      return;
    }
    clientNameRequested.add(id);
    const found = await anagraficaService.getById(Number(id));
    const name = (found?.rag_soc ?? "").trim();
    if (name && !clientNameHints.value[id]) clientNameHints.value[id] = name;
  },
  { immediate: true },
);

/**
 * Lane country filter. `side` is 'P' (origin) or 'D' (destination). Uses the
 * backend's country_iso + location_type pair, which only targets ONE side at
 * a time — applying a destination country replaces an origin one.
 */
function setLaneFilter(side: "P" | "D", country: string): void {
  const v = (country ?? "").trim().toUpperCase();
  if (!v) return;
  store.applyState({ country_iso: v, location_type: side, page: 1 });
  flagHints.value.country_iso = v;
  void store.fetchPage();
}

/** Human label for the active date range chip. "= day" when both bounds match. */
const dateRangeLabel = computed<string>(() => {
  const from = state.value.date_from;
  const to = state.value.date_to;
  if (from && to)
    return from === to ? from : t("filters.value.date_range", { from, to });
  if (from) return t("filters.value.date_from", { date: from });
  return t("filters.value.date_until", { date: to });
});

const activeFilters = computed<ActiveFilter[]>(() => {
  const out: ActiveFilter[] = [];
  for (const field of COLUMN_FILTER_FIELDS) {
    const value = (state.value as Record<string, unknown>)[field];
    if (typeof value === "string" && value !== "") {
      out.push({
        field,
        group: t(FILTER_GROUP_KEY[field]),
        value,
        iso: flagHints.value[field],
      });
    }
  }
  // Cliente (id_cliente). Es el filtro que aplica el clic en el nombre de
  // cliente de una fila; sin chip el listado quedaría acotado sin forma de
  // volver atrás. Se muestra el nombre, no el id.
  if (state.value.id_cliente) {
    out.push({
      field: "id_cliente",
      group: t("filters.group.client"),
      value:
        clientNameHints.value[String(state.value.id_cliente)] ||
        String(state.value.id_cliente),
    });
  }
  // Country (country_iso + location_type). One chip, labelled by side
  // (origin/destination), with the flag rendered from the ISO.
  if (state.value.country_iso) {
    out.push({
      field: "country_iso",
      // Sin lado el backend busca en origen Y destino: el chip dice «País».
      group:
        state.value.location_type === "P"
          ? t("filters.group.origin_country")
          : state.value.location_type === "D"
            ? t("filters.group.dest_country")
            : t("filters.group.country"),
      value: state.value.country_iso,
      iso: state.value.country_iso,
    });
  }
  // Date range (topbar popover OR clicking a row's Created time). A single
  // chip covers both bounds so removing it clears the whole range.
  if (state.value.date_from || state.value.date_to) {
    out.push({
      field: "date_range",
      group: t("filters.group.date"),
      value: dateRangeLabel.value,
    });
  }
  // Unread-chat filter (entered from the platform chat badge). Without a chip
  // the listing looks arbitrarily truncated with no way back to the full list.
  if (state.value.scope === "own") {
    out.push({
      field: "scope",
      group: t("filters.group.scope"),
      value: t("filters.value.scope_own"),
    });
  }
  if (state.value.chat_unread) {
    out.push({
      field: "chat_unread",
      group: t("filters.group.chat_unread"),
      value: t("filters.value.chat_unread_yes"),
    });
  }
  if (activeHomeKpi.value) {
    out.push({
      field: "type",
      group: kpiGroupLabel(t, activeHomeKpi.value.group),
      value: kpiLabel(t, activeHomeKpi.value),
      color:
        activeHomeKpi.value.variant === "error"
          ? "error"
          : activeHomeKpi.value.variant === "warning"
            ? "warning"
            : activeHomeKpi.value.variant === "success"
              ? "success"
              : "primary",
    });
  }
  for (const def of SHIPMENT_ADVANCED_CHIPS) {
    const value = String(state.value[def.field] ?? "");
    if (!value) continue;
    out.push({
      field: def.field,
      group: t(def.label),
      // Texto de la opción del panel («Sí», «En curso»…), no el valor crudo.
      value: def.yesNo
        ? t("common.yes")
        : (def.field === "id_servizio" && serviceNameHints.value[value]) ||
          filterOptionLabel(SHIPMENT_FILTER_OPTIONS[def.field], value, t),
    });
  }
  return out;
});

const SHIPMENT_ADVANCED_CHIPS: Array<{
  field: keyof typeof state.value;
  label: string;
  yesNo?: boolean;
}> = [
  { field: "id", label: "filters.shipment.fields.shipment_id" },
  { field: "AWB_forn", label: "filters.shipment.fields.awb" },
  { field: "RIF_cliente", label: "filters.fields.client_ref" },
  { field: "id_fornitore", label: "filters.shipment.fields.courier" },
  { field: "note", label: "filters.fields.notes" },
  { field: "city", label: "filters.shipment.fields.dest_city" },
  { field: "controllata", label: "filters.fields.controlled" },
  { field: "consegna_firma", label: "filters.fields.delivered" },
  { field: "consegna_stato", label: "filters.shipment.fields.delivery_state" },
  { field: "presa_stato", label: "filters.shipment.fields.pickup_status" },
  { field: "archiviata", label: "filters.fields.archived" },
  { field: "stato_giac", label: "filters.shipment.fields.storage_state" },
  { field: "cargo_leg", label: "filters.shipment.fields.cargo_leg" },
  { field: "incomplete", label: "filters.fields.incomplete" },
  {
    field: "has_contrassegno",
    label: "filters.shipment.fields.has_cod",
    yesNo: true,
  },
  {
    field: "has_assicurazione",
    label: "filters.fields.has_insurance",
    yesNo: true,
  },
  { field: "peso_da", label: "filters.fields.weight_from" },
  { field: "peso_a", label: "filters.fields.weight_to" },
  { field: "peso_tassax", label: "filters.shipment.fields.chargeable_weight" },
  { field: "id_servizio", label: "filters.shipment.fields.service_id" },
];

function removeFilter(field: string): void {
  if (field === "type") {
    store.applyState({ type: "all", kpi: "", page: 1 });
  } else if (field === "date_range") {
    store.applyState({ date_from: "", date_to: "", page: 1 });
  } else if (field === "country_iso") {
    store.applyState({ country_iso: "", location_type: "", page: 1 });
    delete flagHints.value.country_iso;
  } else {
    store.applyState({ [field]: "", page: 1 });
    delete flagHints.value[field];
  }
  void store.fetchPage();
}

function clearAllFilters(): void {
  store.applyState(shipmentResetFilters(state.value));
  flagHints.value = {};
  clientNameHints.value = {};
  serviceNameHints.value = {};
  void store.fetchPage();
}

const filterPanelOpen = ref(false);
const toasts = useToastStore();

const selected = ref<ShipmentListRow[]>([]);
const bulkBusy = ref(false);
const selectedIds = computed<number[]>(() => selected.value.map((r) => r.id));
watch(selectedIds, (ids) => setCopilotSelection("shipment-list", ids));
useCopilotRefresh(() => store.fetchPage());

/**
 * Params handed to the export endpoint — the very same ones the listing sends,
 * minus pagination.
 *
 * The backend runs them through the same Shipments_List_Request_Handler the
 * listing uses, so the file covers exactly what is on screen: all ~60 filters
 * and the KPI presets, not a subset. Pagination is dropped on purpose — an
 * export covers the whole result set, not the page being viewed.
 */
const exportParams = computed<Record<string, unknown>>(() => {
  const {
    page: _page,
    per_page: _perPage,
    ...rest
  } = buildShipmentListQuery(state.value);
  return rest as Record<string, unknown>;
});

// Per-row "launch tracking": id of the row currently tracking (for its spinner).
const trackingId = ref<number | null>(null);
async function onLaunchTracking(id: number): Promise<void> {
  trackingId.value = id;
  try {
    const r = await shipmentService.launchTracking(id);
    if (r.success && (r.processed ?? 0) > 0) {
      toasts.push("success", t("listing.toast.tracking_ok"));
      void store.fetchPage();
    } else {
      toasts.push("error", r.error || t("listing.toast.tracking_failed"));
    }
  } catch (err) {
    toasts.push("error", (err as Error).message);
  } finally {
    trackingId.value = null;
  }
}

// Lote: ids saneados contra las filas cargadas (nunca de la URL ni de estado obsoleto), tope, confirmación
// y resultado por elemento. La autoridad es el API (403 si algún id no es del usuario): ver bulkRun.ts.
// Colas de trabajo del selector: las mismas del catálogo de la home (un solo origen).
const shipmentQueues = queuesForPage(HOME_KPI_CATALOG, "shipment-list");

const confirmStore = useConfirmStore();
const bulkRun = useBulkRun<ShipmentListRow>({
  rows: () => store.rows,
  selected,
  t: (key, params) => t(key, params ?? {}) as string,
  confirm: (o) => confirmStore.ask(o),
  toast: (kind, message) => toasts.push(kind, message),
  describe: (r) => `#${r.id} · ${r.cliente ?? ""}`.trim(),
  // Códigos cortos (TRANSITION_NOT_ALLOWED, NOT_SUPPLIER_PICKUP) se traducen;
  // el resto (borrado, etc.) ya llega como frase legible del backend.
  reasonLabel: (reason, skipped) => {
    // Al marcar como controladas: las incompletas se omiten y se dice qué les falta.
    if (reason === INCOMPLETE_SKIP_REASON) {
      return incompleteSkipText(skipped, (k, p) => t(k, p ?? {}) as string);
    }
    const key = `listing.bulk.skip_reason.${reason}`;
    return te(key) ? (t(key) as string) : reason;
  },
  afterApplied: afterBulk,
});

async function afterBulk(applied: number[]): Promise<void> {
  const leaves = currentActionLeaves && applied.length > 0;
  currentActionLeaves = false;
  // El registro que sale de la cola desaparece al instante; la relectura del API confirma la verdad.
  if (leaves) store.removeRows(applied);
  await store.fetchPage();
  kpi.invalidate();
  void refreshKpiCounts();
  if (leaves && state.value.type !== "all") {
    toasts.push(
      "success",
      total.value > 0
        ? t("listing.queue.left", {
            count: applied.length,
            remaining: total.value,
          })
        : t("listing.queue.empty"),
    );
  }
}

/** Icono y llamada al API de cada acción por lote (las ofrecidas por cola: `shipmentBulkActionsFor`). */
const BULK_ACTION_META: Record<
  ShipmentBulkActionId,
  { icon: string; danger?: boolean }
> = {
  control: { icon: "mdi-check-bold" },
  depart: { icon: "mdi-airplane-takeoff" },
  transit: { icon: "mdi-truck-fast-outline" },
  deliver: { icon: "mdi-package-variant-closed-check" },
  archive: { icon: "mdi-archive-outline", danger: true },
  tracking: { icon: "mdi-radar" },
  pickup_send: { icon: "mdi-send-outline" },
  pickup_confirm: { icon: "mdi-check-circle-outline" },
  pickup_picked: { icon: "mdi-package-up" },
  pickup_failed: { icon: "mdi-alert-circle-outline", danger: true },
  pickup_reset: { icon: "mdi-restore" },
  cod_collected: { icon: "mdi-cash-check" },
  cod_bank: { icon: "mdi-bank-transfer" },
  cod_annul: { icon: "mdi-cash-remove", danger: true },
  delete: { icon: "mdi-delete-outline", danger: true },
  delete_force: { icon: "mdi-delete-alert-outline", danger: true },
  add_supplement: { icon: "mdi-tag-plus-outline" },
  send_label_email: { icon: "mdi-email-arrow-right-outline" },
  send_ldv_email: { icon: "mdi-file-send-outline" },
  send_ldv_mittente: { icon: "mdi-email-fast-outline" },
  create_prese: { icon: "mdi-package-variant-plus" },
};

/**
 * «Elimina forzato» (salta la guarda: facturada, AWB enviado, entregada) solo para el personal TMWE y no mientras
 * suplanta a un partner (el API lo rechaza: ahi actua como el partner). El API vuelve a comprobarlo.
 */
const canForceDelete = computed(() => {
  const ctx = window.__TMWE_OPERATIONS__;
  return Boolean(ctx?.isTmwe) && !ctx?.impersonating;
});

const availableBulkActions = computed<readonly ShipmentBulkActionId[]>(() => {
  const actions = shipmentBulkActionsFor(state.value.type);
  if (!canForceDelete.value || !actions.includes("delete")) return actions;
  return actions.flatMap((a) =>
    a === "delete" ? [a, "delete_force" as const] : [a],
  );
});

/** Cada acción llama a UN endpoint con el set completo; el API autoriza todo o nada (403 si un id no es del usuario). */
function bulkRunner(
  action: ShipmentBulkActionId,
): ((ids: number[]) => ReturnType<typeof shipmentService.bulkControl>) | null {
  switch (action) {
    case "control":
      return (ids) => shipmentService.bulkControl(ids);
    case "archive":
      return (ids) => shipmentService.bulkArchive(ids);
    case "depart":
      return (ids) => shipmentService.bulkDelivery(ids, "2");
    case "transit":
      return (ids) => shipmentService.bulkDelivery(ids, "3");
    case "deliver":
      return (ids) => shipmentService.bulkDelivery(ids, "7");
    case "pickup_send":
      return (ids) => shipmentService.bulkPickup(ids, "W");
    case "pickup_confirm":
      return (ids) => shipmentService.bulkPickup(ids, "C");
    case "pickup_picked":
      return (ids) => shipmentService.bulkPickup(ids, "E");
    case "pickup_failed":
      return (ids) => shipmentService.bulkPickup(ids, "F");
    case "pickup_reset":
      return (ids) => shipmentService.bulkPickup(ids, "N");
    case "cod_collected":
      return (ids) => shipmentService.bulkCod(ids, "C");
    case "cod_bank":
      return (ids) => shipmentService.bulkCod(ids, "B");
    case "cod_annul":
      return (ids) => shipmentService.bulkCod(ids, "CLC");
    case "delete":
      return (ids) => shipmentService.bulkDelete(ids);
    default:
      return null;
  }
}

/** ¿La acción en curso saca el registro de la cola? (para quitar la fila al instante). */
let currentActionLeaves = false;

function runBulkAction(action: ShipmentBulkActionId): Promise<void> {
  if (action === "tracking") return onBulkTracking();
  if (action === "add_supplement") {
    addSupplementDialogOpen.value = true;
    return Promise.resolve();
  }
  if (action === "delete_force") {
    forceDeleteDialogOpen.value = true;
    return Promise.resolve();
  }
  if (action === "send_label_email") {
    sendAwbEmailDialogOpen.value = true;
    return Promise.resolve();
  }
  if (action === "send_ldv_email") {
    sendLdvEmailDialogOpen.value = true;
    return Promise.resolve();
  }
  if (action === "create_prese") {
    createPreseDialogOpen.value = true;
    return Promise.resolve();
  }
  if (action === "send_ldv_mittente") {
    ldvIds.value = selectedIds.value;
    sendLdvDialogOpen.value = true;
    return Promise.resolve();
  }
  const run = bulkRunner(action);
  if (!run) return Promise.resolve();
  currentActionLeaves = actionLeavesQueue(state.value.type, action);
  return bulkRun.execute({
    label: t(`listing.bulk.act.${action}`) as string,
    run,
    danger: BULK_ACTION_META[action].danger,
    successMessage: (n) => t("listing.bulk.done", { count: n }) as string,
    skippedMessage: (done, skipped) =>
      t("listing.bulk.done_skipped", { done, skipped }) as string,
    failedMessage: t("listing.bulk.failed") as string,
  });
}

/**
 * add_supplement necesita elegir QUÉ suplemento y a qué eje antes de poder
 * "ejecutar": el picker (BulkAddSupplementDialog) recoge esos datos y solo
 * entonces se entra al flujo estándar de useBulkRun (confirmación con el
 * recuento, aplicar, resumen de aplicadas/omitidas).
 */
const addSupplementDialogOpen = ref(false);

/** delete_force: el dialogo recoge el motivo; despues entra al flujo estandar de useBulkRun (confirmacion y resumen). */
const forceDeleteDialogOpen = ref(false);

function onForceDeletePicked(reason: string): Promise<void> {
  forceDeleteDialogOpen.value = false;
  currentActionLeaves = actionLeavesQueue(state.value.type, "delete_force");
  return bulkRun.execute({
    label: t("listing.bulk.act.delete_force") as string,
    run: (ids) => shipmentService.bulkDelete(ids, { force: true, reason }),
    danger: true,
    successMessage: (n) => t("listing.bulk.done", { count: n }) as string,
    skippedMessage: (done, skipped) =>
      t("listing.bulk.done_skipped", { done, skipped }) as string,
    failedMessage: t("listing.bulk.failed") as string,
  });
}

function onSupplementPicked(payload: {
  supplementId: number;
  delta: "N" | "S";
  fixPrice?: number;
}): Promise<void> {
  addSupplementDialogOpen.value = false;
  currentActionLeaves = false;
  return bulkRun.execute({
    label: t("listing.bulk.act.add_supplement") as string,
    run: (ids) =>
      shipmentService.bulkAddSupplement(
        ids,
        payload.supplementId,
        payload.delta,
        payload.delta === "N" ? payload.fixPrice : undefined,
        payload.delta === "S" ? payload.fixPrice : undefined,
      ),
    successMessage: (n) => t("listing.bulk.done", { count: n }) as string,
    skippedMessage: (done, skipped) =>
      t("listing.bulk.done_skipped", { done, skipped }) as string,
    failedMessage: t("listing.bulk.failed") as string,
  });
}

/**
 * send_label_email necesita elegir destinatarios, formato (PDF/imagen) y
 * agrupación (un correo por expedición o uno solo con todas) antes de poder
 * "ejecutar": el picker (SendAwbEmailDialog) recoge esos datos y solo
 * entonces se entra al flujo estándar de useBulkRun. Expediciones sin AWB
 * generado se omiten con su motivo (LABEL_UNAVAILABLE), no bloquean el resto.
 */
const sendAwbEmailDialogOpen = ref(false);
/** Igual que el anterior pero para la LDV (documento de viaje de TMWE): mismos pasos y mismo sondeo. */
const sendLdvEmailDialogOpen = ref(false);

/**
 * send_ldv_mittente: el modal pide la vista previa, deja confirmar el destinatario de cada envío y las copias y
 * lanza un trabajo en segundo plano; al terminar se relee el listado (los enviados salen de la cola «Enviar a Mittente»).
 */
const sendLdvDialogOpen = ref(false);
/** Ids del diálogo de envío al remitente: la selección, o las presas recién creadas desde «Crear presas». */
const ldvIds = ref<number[]>([]);

/**
 * create_prese: el modal pide confirmación y llama de uno en uno a `full_shipment_label_generator` (etiqueta del
 * courier + reserva de recogida). Sin endpoint de lote: cada llamada conserva sus permisos y su guarda de AWB ya
 * asignada. Al terminar se relee el listado y se puede abrir el envío de la etiqueta al remitente.
 */
const createPreseDialogOpen = ref(false);
const preseCandidates = computed(() =>
  selected.value.map((r) => ({
    id: r.id,
    awb: r.awb,
    ...(r as { presa_fornitore?: string; presa_stato?: string }),
  })),
);

async function onPreseChanged(): Promise<void> {
  currentActionLeaves = false;
  await afterBulk(selectedIds.value);
}

function onPreseSendLdv(ids: number[]): void {
  ldvIds.value = ids;
  sendLdvDialogOpen.value = true;
}

async function onLdvSent(applied: number[]): Promise<void> {
  currentActionLeaves = false;
  if (applied.length > 0) {
    toasts.push(
      "success",
      t("listing.bulk.done", { count: applied.length }) as string,
    );
  }
  await afterBulk(applied);
}

type LabelEmailPick = {
  recipients: string[];
  cc: string[];
  format: "pdf" | "image";
  grouping: "per_shipment" | "combined";
};

/**
 * Envío masivo por correo de la AWB (etiqueta del courier) o de la LDV. El API lo hace en segundo plano y esta
 * pantalla sondea el avance: `run` solo termina cuando el trabajo acaba, así que useBulkRun muestra «ocupado» y al
 * final el resumen de enviadas/omitidas, igual que el resto de acciones masivas.
 */
function runLabelEmail(
  payload: LabelEmailPick,
  docType: "courier_label" | "ldv",
  label: string,
): Promise<void> {
  currentActionLeaves = false;
  return bulkRun.execute({
    label,
    run: (ids) =>
      labelShareService.sendBulk(
        ids,
        payload.recipients,
        payload.cc,
        payload.format,
        payload.grouping,
        docType,
      ),
    successMessage: (n) => t("listing.bulk.done", { count: n }) as string,
    skippedMessage: (done, skipped) =>
      t("listing.bulk.done_skipped", { done, skipped }) as string,
    failedMessage: t("listing.bulk.failed") as string,
  });
}

function onSendAwbEmailPicked(payload: LabelEmailPick): Promise<void> {
  sendAwbEmailDialogOpen.value = false;
  return runLabelEmail(
    payload,
    "courier_label",
    t("listing.bulk.act.send_label_email") as string,
  );
}

function onSendLdvEmailPicked(payload: LabelEmailPick): Promise<void> {
  sendLdvEmailDialogOpen.value = false;
  return runLabelEmail(
    payload,
    "ldv",
    t("listing.bulk.act.send_ldv_email") as string,
  );
}

async function onBulkTracking(): Promise<void> {
  const { ids: safeIds } = sanitizeBulkIds(
    selectedIds.value,
    new Set(store.rows.map((r) => r.id)),
  );
  if (!safeIds.length) return;
  const count = safeIds.length;
  bulkBusy.value = true;
  try {
    // Enqueues a background job: the tracking runs off-request and persists.
    // We confirm it was queued; the list will reflect new states on its next
    // refresh (the job is not instantaneous).
    const r = await shipmentService.bulkTracking(safeIds);
    if (r.success && r.queued) {
      toasts.push("success", t("listing.toast.tracking_queued", count));
      selected.value = [];
    } else {
      toasts.push("error", r.error || t("listing.toast.tracking_failed"));
    }
  } catch (err) {
    toasts.push("error", (err as Error).message);
  } finally {
    bulkBusy.value = false;
  }
}

const advancedFilterCount = computed<number>(() => {
  return shipmentActiveFilterCount(state.value);
});

let urlSyncSuppressed = false;

function syncStateToUrl(): void {
  if (urlSyncSuppressed) return;
  const next: Record<string, string> = serializeShipmentListQuery(state.value);
  // `view` (registro abierto en el drawer) NO es un filtro, asi que
  // `serializeShipmentListQuery` no lo incluye y hay que re-adjuntarlo aqui, o
  // cualquier re-sincronizacion del listado lo borraria de la URL.
  // Se lee de `openViewId` y no de `route.query.view` porque vue-router
  // actualiza `route` de forma asincrona: este watcher puede correr con la
  // ruta anterior, cuando `view` todavia no esta en la query.
  if (openViewId.value != null) next.view = String(openViewId.value);
  next.work_view = activeWorkView.value.id;
  const cur = route.query;
  const sameKeys =
    Object.keys(next).length === Object.keys(cur).length &&
    Object.entries(next).every(([k, v]) => String(cur[k] ?? "") === v);
  if (sameKeys) return;
  router.replace({ query: next });
}

function syncUrlToState(): void {
  const parsed = parseShipmentListQuery(route.query as Record<string, unknown>);
  urlSyncSuppressed = true;
  store.applyState(parsed);
  urlSyncSuppressed = false;
}

function onFilterChange(): void {
  state.value.page = 1;
  void store.fetchPage();
}

function localIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function setDatePreset(days: number): void {
  const to = new Date();
  const from = new Date(to);
  from.setDate(from.getDate() - Math.max(0, days - 1));
  store.applyState({
    date_from: localIsoDate(from),
    date_to: localIsoDate(to),
    page: 1,
  });
  void store.fetchPage();
}

/**
 * Registro abierto en el drawer, en estado LOCAL.
 *
 * Es la fuente de verdad sincrona: `route.query.view` solo existe despues de
 * que vue-router resuelva la navegacion, y los watchers de sincronizacion
 * (`syncStateToUrl`) pueden correr antes de eso. Manteniendo el id aqui, la
 * URL y el drawer nunca discrepan.
 */
const openViewId = ref<number | null>(null);

/**
 * Marca de tiempo de la ultima apertura. `v-navigation-drawer` con `temporary`
 * cierra al detectar un clic fuera, y el propio clic que abre el drawer sigue
 * burbujeando cuando el panel ya esta montado: Vuetify lo lee como
 * "clic fuera" y emite `update:model-value=false` de inmediato. Ese falso
 * cierre es el que borraba `?view=` y dejaba el drawer invisible.
 */
let lastOpenAt = 0;

function openShipment(id: string | number): void {
  lastOpenAt = performance.now();
  openViewId.value = Number(id);
  void router.replace({ query: { ...route.query, view: String(id) } });
}

/** Lee `?view=` de la URL y devuelve el id, o null si no es valido. */
function parseViewId(q: typeof route.query): number | null {
  const raw = Array.isArray(q.view) ? q.view[0] : q.view;
  const id = Number(raw);
  return Number.isInteger(id) && id > 0 ? id : null;
}

/**
 * La URL alimenta el estado SOLO cuando trae un id (deep-link, atras/adelante,
 * prev/next del navegador de registros).
 *
 * NO se cierra el drawer cuando `view` desaparece de la URL: `syncStateToUrl`
 * reescribe la query cada vez que cambia el estado del listado, y en esa
 * reescritura `view` puede perderse un instante. Si aqui se hiciera
 * `openViewId = null`, ese parpadeo cerraria el drawer de forma permanente
 * (era exactamente el bug: la URL revertia a `/shipment/list` sin `view`).
 * El cierre es siempre explicito, via `setDrawerOpen(false)`.
 */
watch(
  () => route.query.view,
  (raw) => {
    const fromUrl = parseViewId({ view: raw } as typeof route.query);
    if (fromUrl != null && fromUrl !== openViewId.value) {
      openViewId.value = fromUrl;
    }
  },
  { immediate: true },
);

/**
 * Reinstala `?view=` si una reescritura de la query lo dejo fuera mientras el
 * drawer sigue abierto. Cubre el caso en que `syncStateToUrl` corra con la
 * ruta antigua: la URL vuelve a reflejar el registro abierto, de modo que el
 * enlace se puede copiar y la recarga mantiene el drawer.
 */
watch(
  () => [route.query.view, openViewId.value] as const,
  ([raw, open]) => {
    if (open == null) return;
    if (parseViewId({ view: raw } as typeof route.query) === open) return;
    void router.replace({ query: { ...route.query, view: String(open) } });
  },
);

const viewId = computed<number | null>(() => openViewId.value);

const drawerOpen = computed<boolean>(() => viewId.value != null);

function setDrawerOpen(open: boolean): void {
  if (open) return;
  // Ignora el cierre espurio que Vuetify emite en cuanto se monta el drawer:
  // el clic que lo abrio sigue propagandose y `temporary` lo interpreta como
  // clic-fuera. Un cierre real del usuario (boton, Esc, velo) siempre llega
  // mucho despues de esa ventana.
  if (performance.now() - lastOpenAt < 400) return;
  openViewId.value = null;
  if (route.query.view == null) return;
  const query = { ...route.query };
  delete query.view;
  void router.replace({ query });
}

/** URL absoluta del detalle Vue moderno (para "abrir en nueva pestaña"),
 *  preservando el filtro actual del listado en la query para que el
 *  RecordNavigator reconstruya el mismo cohorte también en la pestaña nueva. */
function detailHref(id: string | number): string {
  const qs = new URLSearchParams(
    Object.entries(route.query).flatMap(([k, v]) =>
      v == null
        ? []
        : Array.isArray(v)
          ? v.map((x) => [k, String(x)])
          : [[k, String(v)]],
    ),
  ).toString();
  // "Abrir en nueva pestaña": dentro de operations el detalle es una ruta hash
  // (#/shipment/:id). La URL vieja /shipment/:id ahora redirige al listado, así
  // que apuntamos directamente a la ruta de operations con el filtro en la query.
  // Delegar en detailHref en vez de rearmar la URL aquí: el prefijo de la SPA
  // (hoy /ops, antes /operations#) vive en navTargets, y tenerlo duplicado en
  // cada listado es lo que dejó estos enlaces apuntando al esquema viejo.
  return spaDetailHref("shipment", id, qs);
}

/** Abre el listado de postfacturación (réplica de la vista legacy faddebit2). */
function openRecharge(): void {
  router.push({ name: "recharge-list" });
}

/**
 * Compact representation of the active filter set — used as the cache
 * key for the list context so two tabs filtered differently don't
 * restore over each other.
 */
function serializeFilterKey(): string {
  const q = serializeShipmentListQuery(state.value);
  return Object.keys(q)
    .sort()
    .map((k) => `${k}=${q[k]}`)
    .join("&");
}

/** Empty-date guard shared by the time/day helpers. */
function isEmptyDate(s: string | null | undefined): s is null | undefined | "" {
  return !s || s === "0000-00-00" || s === "0000-00-00 00:00:00";
}

/** "2026-06-01 14:32:00" → "2026-06-01". Shown in Created + used as the day filter value. */
function dayOf(s: string | null | undefined): string {
  if (isEmptyDate(s)) return "";
  return (s as string).slice(0, 10);
}

/**
 * Filter to the single day a row was created. Sets date_from = date_to =
 * that day; the backend turns date_to into `<= day 23:59:59`, so the
 * effective window is 00:00:00 → 23:59:59 of that day.
 */
function filterByDay(s: string | null | undefined): void {
  const day = dayOf(s);
  if (!day) return;
  store.applyState({ date_from: day, date_to: day, page: 1 });
  void store.fetchPage();
}

function statusBadges(
  item: ShipmentListRow,
): Array<{ label: string; color: string }> {
  const out: Array<{ label: string; color: string }> = [];
  // item.status.label comes from the backend — rendered as-is (not i18n'd).
  if (item.status.label) {
    out.push({
      label: item.status.label,
      color: item.status.color || "default",
    });
  } else {
    const delivered =
      item.dates.delivered && item.dates.delivered !== "0000-00-00 00:00:00";
    if (delivered) {
      out.push({
        label: t("enums.shipment_status.delivered"),
        color: "success",
      });
    } else if (item.awb) {
      out.push({ label: t("enums.shipment_status.in_transit"), color: "info" });
    } else {
      out.push({ label: t("enums.shipment_status.draft"), color: "default" });
    }
  }
  if (item.cod.amount > 0) {
    out.push({
      label: t("enums.cod_amount", {
        amount: formatAmount(item.cod.amount, undefined, locale.value),
      }),
      color: codChipColor(item.cod.collected),
    });
  }
  return out;
}

watch(() => state.value, syncStateToUrl, { deep: true });

/**
 * Sincroniza URL -> estado del listado, IGNORANDO `view`.
 *
 * `view` es el registro abierto en el drawer, no un filtro: no forma parte de
 * `ShipmentListUrlState` ni de `serializeShipmentListQuery`. Observando
 * `route.query` entero, abrir el drawer (que solo anade `?view=`) disparaba
 * `syncUrlToState` -> `applyState` -> reemplazo de `state.value` -> el watch
 * `deep` de arriba -> `syncStateToUrl`, que reescribia la query. Ese
 * ida y vuelta cerraba el drawer recien abierto.
 *
 * Se observa por tanto la query SIN `view`, serializada: solo los cambios de
 * filtro real re-sincronizan el estado.
 */
watch(() => {
  const { view: _view, ...filters } = route.query;
  return JSON.stringify(filters);
}, syncUrlToState);

/**
 * Los KPI cuentan sobre el MISMO filtro que el listado, así que se recalculan
 * cuando cambia el filtro — pero no al paginar, reordenar o cambiar de tile
 * (`type`), que no alteran el conjunto contado y solo añadirían tráfico.
 */
/** true mientras `enterList` carga la página (ver watcher de los KPI). */
let entering = false;

watch(kpiFilterKey, () => {
  // Durante la entrada al listado el propio `enterList` los pide DESPUÉS de
  // la página; aquí solo se atienden los cambios de filtro posteriores.
  if (entering) return;
  void refreshKpiCounts();
});

// Cola de trabajo por defecto (Jose_master: LISTA.coda('dacontr')): quien entra al listado SIN ningún
// parámetro cae en «Por controlar», no en «todas». Solo el personal TMWE (`is_admin`): es su flujo de
// trabajo; el partner sigue viendo todo. Solo en la primera entrada: al volver de un detalle manda la URL,
// y quien eligió «Todas» a mano no vuelve a la cola. Cualquier parámetro (?search=, ?id_cliente=,
// ?view=…) significa «vengo por un registro o contexto»: sin cola.
const { isAdmin } = useNavRole();
let firstEntry = true;

async function enterList(): Promise<void> {
  entering = true;
  const useDefaultQueue =
    firstEntry && isAdmin.value && Object.keys(route.query).length === 0;
  firstEntry = false;
  try {
    syncUrlToState();
    if (useDefaultQueue) {
      store.applyState({ type: DEFAULT_SHIPMENT_QUEUE, kpi: "", page: 1 });
    }
    await store.fetchPage();
  } finally {
    entering = false;
  }
  // Después del listado, nunca antes: los KPI son secundarios y no deben
  // competir por conexiones con la página que el operador espera ver.
  void refreshKpiCounts();

  // If we returned via "Torna alla lista" the URL carries `restore=1`.
  // Pop the stash and try to scroll the previously-clicked row into
  // view; if the row is no longer rendered (paged off, filter
  // mutated) we fall back to the saved scrollY inside restoreListScroll.
  if (route.query.restore === "1") {
    const ctx = loadListContext("shipment-list");
    if (ctx && ctx.filterKey === serializeFilterKey()) {
      restoreListScroll(ctx);
    }
    clearListContext("shipment-list");
    // Drop `restore=1` from the URL so a refresh doesn't replay it.
    const cleaned = { ...route.query };
    delete (cleaned as Record<string, unknown>).restore;
    void router.replace({ query: cleaned });
  }
}

// ME1: bajo <KeepAlive> (ver OperationsShell.vue), volver de un detalle ya
// NO remonta la página — la reactiva. `useListEntry` carga en `onMounted` y
// recarga solo en las reactivaciones POSTERIORES: la primera activación, que
// Vue dispara justo después de `mounted`, se ignora (antes repetía la carga y
// los 3 recuentos de KPI). Al reactivar se invalidan los KPI para que se
// vuelvan a contar aunque el filtro no haya cambiado.
useListEntry(enterList, { onReenter: kpi.invalidate });

// Al volver a la pestaña tras un rato, se relee la cola (otro operador o el proceso de fondo pudieron
// moverla). No se toca la lista si hay una ficha abierta, un diálogo, filas seleccionadas o una carga.
useVisibilityRefresh({
  refresh: () => {
    kpi.invalidate();
    void refreshKpiCounts();
    return store.fetchPage();
  },
  isBusy: () =>
    store.loading ||
    bulkRun.busy.value ||
    bulkBusy.value ||
    selected.value.length > 0 ||
    openViewId.value != null ||
    !!confirmStore.active,
});

// Leaving the listing: cancel the in-flight page and clear any stale error.
// Without this the request keeps running against a page nobody is looking at,
// and because the store is a module singleton its error would be rendered
// again on the next mount. onDeactivated cubre la ida a un detalle bajo
// KeepAlive (no dispara onBeforeUnmount); onBeforeUnmount sigue cubriendo un
// desmontaje real (fuera de KeepAlive, o si se saca del include).
onBeforeUnmount(() => {
  store.cancelInFlight();
  kpi.abort();
  queueCountsAbort?.abort();
});

onDeactivated(() => {
  store.cancelInFlight();
  kpi.abort();
  queueCountsAbort?.abort();
});
</script>

<style scoped>
.font-mono {
  font-family: "SF Mono", Menlo, Consolas, monospace;
  font-size: 0.875em;
}

/* Destination cell — flag leads the address block so the operator can
   scan lanes by country at a glance. */
.dest-cell {
  display: flex;
  align-items: center;
  gap: 9px;
}
.dest-flag-btn {
  flex: 0 0 auto;
  padding: 2px;
  border: 0;
  background: none;
  cursor: pointer;
  line-height: 0;
  border-radius: 5px;
  transition:
    background 0.12s,
    box-shadow 0.12s;
}
.dest-flag-btn:hover:not(:disabled) {
  background: rgba(var(--v-theme-primary), 0.1);
  box-shadow: 0 0 0 3px rgba(var(--v-theme-primary), 0.1);
}
.dest-flag-btn:disabled {
  cursor: default;
}
.dest-flag-btn:focus-visible {
  outline: none;
  box-shadow: 0 0 0 2px rgb(var(--v-theme-primary));
}
.dest-text {
  min-width: 0;
}

/* Dos líneas: el cliente arriba y el segundo dato debajo (antes salían pegados). */
.client-cell {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
}
.client-cell__name {
  display: flex;
  align-items: center;
  max-width: 100%;
}
/* ── Filterable values ── any row value that applies a column filter on
   click. Bare <button> for accessibility, styled to read as inline text
   until hovered. (Mirrors CargoListPage.) */
.note-cell {
  max-width: 200px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.filterable {
  display: inline-block;
  max-width: 100%;
  padding: 0;
  border: 0;
  background: none;
  font: inherit;
  color: inherit;
  text-align: left;
  cursor: pointer;
  border-radius: 4px;
  transition:
    color 0.12s,
    background 0.12s,
    box-shadow 0.12s;
}
.filterable:hover {
  color: rgb(var(--v-theme-primary));
  background: rgba(var(--v-theme-primary), 0.08);
  box-shadow: 0 0 0 3px rgba(var(--v-theme-primary), 0.08);
}
.filterable:focus-visible {
  outline: none;
  box-shadow: 0 0 0 2px rgb(var(--v-theme-primary));
}

/* ── Topbar date popover ── */
.topbar-iconbtn--active {
  color: rgb(var(--v-theme-primary));
  border-color: rgba(var(--v-theme-primary), 0.5);
}
.topbar-datepop {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px;
  min-width: 220px;
  margin-top: 6px;
}
.date-presets {
  display: flex;
  align-items: center;
  gap: 4px;
}
</style>
