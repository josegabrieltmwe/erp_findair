<script setup lang="ts">
import { todayLocal } from "@shared/utils/date";
import { localizedErrorText } from "@shared/utils/apiError";
import { computed, onMounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { formatAmount } from "@shared/utils/format";
import ConfirmDialog from "@shared/ui/ConfirmDialog.vue";
import ListingDataView from "@shared/listing/ListingDataView.vue";
import { usePagedListSource } from "@shared/listing/usePagedListSource";
import type { DataTableHeader } from "@shared/listing/types";
import { useToastStore } from "@shared/stores/toast.store";
import { fetchCarriers } from "../services/cod.service";
import {
  assignReport,
  createReport,
  exportCod,
  fetchList,
  fetchSummary,
  previewReport,
  reconcile,
  saveBase64File,
  type ReportPreview,
  type ReconList,
  type ReconRow,
  type ReconSummary,
} from "../services/reconciliation.service";
import {
  COLLECT_STATES,
  DEFAULT_COLLECT_STATE,
  isValidReportId,
  rememberAmounts,
  selectedTotalKnown,
  stateLabelKey,
} from "../reconciliation.logic";
import { capabilities } from "../env";
import type { Carrier } from "../types";

const { t, te, locale } = useI18n();
const toasts = useToastStore();
const caps = capabilities();

const today = (): string => todayLocal();
const money = (v: number): string =>
  formatAmount(Number(v), undefined, locale.value);

const tab = ref<ReconList>("pending");
const rows = ref<ReconRow[]>([]);
const total = ref(0);
const page = ref(1);
const perPage = ref(25);
const loading = ref(false);
const error = ref<string | null>(null);
const selected = ref<number[]>([]);
// Importes vistos por id: la selección sobrevive al paginar y el total debe incluirla.
const knownAmounts = ref<Record<number, number>>({});

const dateFrom = ref("");
const dateTo = ref("");
const carrierId = ref<number | null>(null);
const carriers = ref<Carrier[]>([]);

const summary = ref<ReconSummary | null>(null);

const headers = computed(() => [
  { title: t("cod_assegni.recon.col.id"), key: "id", sortable: false },
  { title: t("cod_assegni.recon.col.awb"), key: "AWB_forn", sortable: false },
  {
    title: t("cod_assegni.recon.col.customer"),
    key: "cliente_nome",
    sortable: false,
  },
  {
    title: t("cod_assegni.recon.col.shipped"),
    key: "data_sped0",
    sortable: false,
  },
  {
    title: t("cod_assegni.recon.col.delivered"),
    key: "consegna_data",
    sortable: false,
  },
  {
    title: t("cod_assegni.recon.col.amount"),
    key: "contras_imp",
    sortable: false,
    align: "end" as const,
  },
  {
    title: t("cod_assegni.recon.col.state"),
    key: "contras_incasso",
    sortable: false,
  },
  ...(tab.value === "to_report"
    ? [
        {
          title: t("cod_assegni.recon.col.collected_on"),
          key: "contras_data_inc",
          sortable: false,
        },
      ]
    : []),
  { title: "", key: "actions", sortable: false, align: "end" as const },
]);

async function load(): Promise<void> {
  loading.value = true;
  error.value = null;
  try {
    const res = await fetchList(
      tab.value,
      {
        date_from: dateFrom.value,
        date_to: dateTo.value,
        carrier_id: carrierId.value,
      },
      page.value,
      perPage.value,
    );
    // El API devuelve el id como texto: el listado y la selección necesitan un id numérico.
    const items = res.items.map((it) => ({ ...it, id: Number(it.id) }));
    rows.value = items;
    knownAmounts.value = rememberAmounts(knownAmounts.value, items);
    for (const it of items) knownRows.value[it.id] = it;
    total.value = res.total;
  } catch (e) {
    error.value =
      e instanceof Error ? e.message : t("cod_assegni.recon.load_failed");
  } finally {
    loading.value = false;
  }
}

async function loadSummary(): Promise<void> {
  try {
    summary.value = await fetchSummary(dateFrom.value, dateTo.value);
  } catch {
    summary.value = null;
  }
}

function refreshAll(): void {
  selected.value = [];
  void load();
  void loadSummary();
}

onMounted(async () => {
  refreshAll();
  try {
    carriers.value = await fetchCarriers();
  } catch {
    carriers.value = [];
  }
});

watch(tab, () => {
  page.value = 1;
  selected.value = [];
  void load();
});
watch([dateFrom, dateTo, carrierId], () => {
  page.value = 1;
  refreshAll();
});

function onPage(p: number): void {
  page.value = p;
  void load();
}

/* ── Listado común (ListingDataView) ───────────────────── */
const pageModel = computed({
  get: () => page.value,
  set: (p: number) => onPage(p),
});
const listSource = usePagedListSource<ReconRow>({
  rows,
  total,
  page: pageModel,
  perPage,
  loading,
  error,
  reload: load,
});
/** Fila original de una fila del listado. */
function r(item: { id: number }): ReconRow {
  return listSource.rowOf(item.id) as ReconRow;
}
// La selección sobrevive al paginar: se guardan las filas ya vistas por id.
const knownRows = ref<Record<number, ReconRow>>({});
const selectedRows = computed(() =>
  selected.value
    .map((id) => knownRows.value[id])
    .filter((x): x is ReconRow => !!x),
);
function onSelect(list: Array<{ id: number }>): void {
  selected.value = list.map((x) => x.id);
}

/* ── Selección ─────────────────────────────────────────── */
const selTotal = computed(() =>
  selectedTotalKnown(knownAmounts.value, selected.value),
);

/* ── Marcar como cobrado ───────────────────────────────── */
const collectTarget = ref<ReconRow | null>(null);
const collectDate = ref(today());
const collectState = ref<string>(DEFAULT_COLLECT_STATE);
const collectConfirm = ref(false);
const saving = ref(false);

const stateItems = computed(() =>
  COLLECT_STATES.map((s) => ({ value: s, title: t(stateLabelKey(s)) })),
);

function openCollect(r: ReconRow): void {
  collectTarget.value = r;
  collectDate.value = today();
  collectState.value = DEFAULT_COLLECT_STATE;
}

async function doCollect(): Promise<void> {
  const r = collectTarget.value;
  if (!r) return;
  saving.value = true;
  try {
    await reconcile(r.id, collectDate.value, collectState.value);
    toasts.push("success", t("cod_assegni.recon.collect.done", { id: r.id }));
    collectConfirm.value = false;
    collectTarget.value = null;
    refreshAll();
  } catch (e) {
    collectConfirm.value = false;
    toasts.push("error", localizedErrorText(e, { t, te }));
  } finally {
    saving.value = false;
  }
}

/* ── Asignar a remesa ──────────────────────────────────── */
const assignOpen = ref(false);
const assignConfirm = ref(false);
const reportId = ref("");

function openAssign(): void {
  reportId.value = "";
  assignOpen.value = true;
}

async function doAssign(): Promise<void> {
  saving.value = true;
  try {
    const res = await assignReport(selected.value, Number(reportId.value));
    toasts.push(
      "success",
      t("cod_assegni.recon.assign.done", {
        count: res.count,
        report: reportId.value,
      }),
    );
    assignConfirm.value = false;
    assignOpen.value = false;
    refreshAll();
  } catch (e) {
    assignConfirm.value = false;
    toasts.push("error", e instanceof Error ? e.message : String(e));
  } finally {
    saving.value = false;
  }
}

/* ── Informe de pago al cliente ───────────────────────── */
const reportOpen = ref(false);
const reportLoading = ref(false);
const reportConfirm = ref(false);
const reportError = ref<string | null>(null);
const reportPreview = ref<ReportPreview | null>(null);
const reportRecipients = ref<string[]>([]);

async function openReport(): Promise<void> {
  reportPreview.value = null;
  reportError.value = null;
  reportRecipients.value = [];
  reportOpen.value = true;
  reportLoading.value = true;
  try {
    const p = await previewReport(selected.value);
    reportPreview.value = p;
    reportRecipients.value = [...p.recipients];
  } catch (e) {
    reportError.value = localizedErrorText(e, { t, te });
  } finally {
    reportLoading.value = false;
  }
}

async function doCreateReport(): Promise<void> {
  const p = reportPreview.value;
  if (!p || !reportRecipients.value.length) return;
  saving.value = true;
  try {
    // Solo se manda la lista si el usuario quitó a alguien: sin ella el servidor usa todos los del cliente.
    const subset =
      reportRecipients.value.length === p.recipients.length
        ? undefined
        : reportRecipients.value;
    const res = await createReport(selected.value, subset);
    toasts.push(
      "success",
      t("cod_assegni.recon.report.done", {
        report: res.report_id,
        shipments: res.count,
        amount: money(res.total),
      }),
    );
    reportConfirm.value = false;
    reportOpen.value = false;
    refreshAll();
  } catch (e) {
    reportConfirm.value = false;
    toasts.push("error", localizedErrorText(e, { t, te }));
  } finally {
    saving.value = false;
  }
}

/* ── Exportar ──────────────────────────────────────────── */
const exportOpen = ref(false);
const exportFrom = ref("");
const exportTo = ref("");
const exportFormat = ref<"xlsx" | "csv">("xlsx");
const exporting = ref(false);
const exportError = ref<string | null>(null);

function openExport(): void {
  exportFrom.value = dateFrom.value;
  exportTo.value = dateTo.value;
  exportError.value = null;
  exportOpen.value = true;
}

async function doExport(): Promise<void> {
  exporting.value = true;
  exportError.value = null;
  try {
    saveBase64File(
      await exportCod(exportFrom.value, exportTo.value, exportFormat.value),
    );
    exportOpen.value = false;
  } catch (e) {
    exportError.value = e instanceof Error ? e.message : String(e);
  } finally {
    exporting.value = false;
  }
}
</script>

<template>
  <div class="pa-4">
    <div class="d-flex align-center flex-wrap ga-2 mb-3">
      <v-btn variant="text" icon="mdi-arrow-left" :to="{ name: 'cod' }" />
      <div class="text-h6">{{ t("cod_assegni.recon.title") }}</div>
      <v-spacer />
      <v-btn variant="tonal" prepend-icon="mdi-download" @click="openExport">
        {{ t("cod_assegni.recon.export.button") }}
      </v-btn>
    </div>

    <!-- Resumen -->
    <div v-if="summary" class="d-flex flex-wrap ga-3 mb-3">
      <v-card variant="tonal" class="pa-3">
        <div class="text-caption">
          {{ t("cod_assegni.recon.summary.total") }}
        </div>
        <div class="text-subtitle-1">
          {{ summary.total_shipments }} · {{ money(summary.total_amount) }}
        </div>
      </v-card>
      <v-card variant="tonal" color="warning" class="pa-3">
        <div class="text-caption">
          {{ t("cod_assegni.recon.summary.pending") }}
        </div>
        <div class="text-subtitle-1">
          {{ summary.pending_count }} · {{ money(summary.pending_amount) }}
        </div>
      </v-card>
      <v-card variant="tonal" color="info" class="pa-3">
        <div class="text-caption">
          {{ t("cod_assegni.recon.summary.to_report") }}
        </div>
        <div class="text-subtitle-1">{{ summary.to_report_count }}</div>
      </v-card>
      <v-card variant="tonal" color="success" class="pa-3">
        <div class="text-caption">
          {{ t("cod_assegni.recon.summary.reported") }}
        </div>
        <div class="text-subtitle-1">{{ summary.reported_count }}</div>
      </v-card>
      <v-card variant="tonal" class="pa-3">
        <div class="text-caption">
          {{ t("cod_assegni.recon.summary.cancelled") }}
        </div>
        <div class="text-subtitle-1">{{ summary.cancelled_count }}</div>
      </v-card>
    </div>

    <v-tabs v-model="tab" class="mb-3">
      <v-tab value="pending">{{ t("cod_assegni.recon.tab.pending") }}</v-tab>
      <v-tab value="to_report">{{
        t("cod_assegni.recon.tab.to_report")
      }}</v-tab>
    </v-tabs>

    <div class="d-flex flex-wrap ga-3 mb-3 align-center">
      <v-text-field
        v-model="dateFrom"
        type="date"
        :label="t('cod_assegni.recon.filter.from')"
        density="comfortable"
        variant="outlined"
        clearable
        hide-details
        style="max-width: 190px"
      />
      <v-text-field
        v-model="dateTo"
        type="date"
        :label="t('cod_assegni.recon.filter.to')"
        density="comfortable"
        variant="outlined"
        clearable
        hide-details
        style="max-width: 190px"
      />
      <v-select
        v-model="carrierId"
        :items="carriers"
        item-title="label"
        item-value="id"
        :label="t('cod_assegni.recon.filter.carrier')"
        density="comfortable"
        variant="outlined"
        clearable
        hide-details
        style="max-width: 240px"
      />
      <v-spacer />
      <template v-if="tab === 'to_report' && caps.canWrite">
        <span v-if="selected.length" class="text-body-2">
          {{
            t("cod_assegni.recon.selected", {
              count: selected.length,
              amount: money(selTotal),
            })
          }}
        </span>
        <v-btn
          color="primary"
          prepend-icon="mdi-email-fast-outline"
          :disabled="!selected.length"
          @click="openReport"
        >
          {{ t("cod_assegni.recon.report.button") }}
        </v-btn>
        <v-btn
          variant="outlined"
          prepend-icon="mdi-file-send-outline"
          :disabled="!selected.length"
          @click="openAssign"
        >
          {{ t("cod_assegni.recon.assign.button") }}
        </v-btn>
      </template>
    </div>

    <v-alert
      v-if="error"
      type="error"
      variant="tonal"
      density="compact"
      class="mb-3"
    >
      {{ error }}
    </v-alert>

    <ListingDataView
      class="cod-list"
      :source="listSource"
      :headers="headers as unknown as DataTableHeader[]"
      mode="paginated"
      :selectable="tab === 'to_report' && caps.canWrite"
      :selected="selectedRows"
      :sort-key-map="{}"
      :no-data-text="t('cod_assegni.recon.empty')"
      @update:selected="onSelect"
    >
      <template #[`cell.id`]="{ item }">{{ r(item).id }}</template>
      <template #[`cell.AWB_forn`]="{ item }">{{ r(item).AWB_forn }}</template>
      <template #[`cell.cliente_nome`]="{ item }">{{
        r(item).cliente_nome
      }}</template>
      <template #[`cell.data_sped0`]="{ item }">{{
        r(item).data_sped0
      }}</template>
      <template #[`cell.consegna_data`]="{ item }">{{
        r(item).consegna_data
      }}</template>
      <template #[`cell.contras_data_inc`]="{ item }">{{
        r(item).contras_data_inc
      }}</template>
      <template #[`cell.contras_imp`]="{ item }">{{
        money(r(item).contras_imp)
      }}</template>
      <template #[`cell.contras_incasso`]="{ item }">
        <v-chip size="small" label variant="tonal">{{
          t(stateLabelKey(r(item).contras_incasso))
        }}</v-chip>
      </template>
      <template #[`cell.actions`]="{ item }">
        <v-btn
          v-if="tab === 'pending' && caps.canWrite"
          size="small"
          variant="tonal"
          color="primary"
          @click.stop="openCollect(r(item))"
        >
          {{ t("cod_assegni.recon.collect.button") }}
        </v-btn>
      </template>
    </ListingDataView>

    <!-- Marcar cobrado -->
    <v-dialog
      :model-value="collectTarget !== null && !collectConfirm"
      max-width="460"
      @update:model-value="(v: boolean) => !v && (collectTarget = null)"
    >
      <v-card v-if="collectTarget">
        <v-card-title class="text-subtitle-1">
          {{ t("cod_assegni.recon.collect.title", { id: collectTarget.id }) }}
        </v-card-title>
        <v-card-text>
          <div class="text-body-2 mb-3">
            {{ collectTarget.AWB_forn }} ·
            {{ money(collectTarget.contras_imp) }}
          </div>
          <v-text-field
            v-model="collectDate"
            type="date"
            :label="t('cod_assegni.recon.collect.date')"
            density="comfortable"
            variant="outlined"
          />
          <v-select
            v-model="collectState"
            :items="stateItems"
            :label="t('cod_assegni.recon.collect.method')"
            density="comfortable"
            variant="outlined"
            hide-details
          />
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="collectTarget = null">{{
            t("cod_assegni.recon.cancel")
          }}</v-btn>
          <v-btn
            color="primary"
            :disabled="!collectDate"
            @click="collectConfirm = true"
          >
            {{ t("cod_assegni.recon.collect.submit") }}
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
    <ConfirmDialog
      v-model="collectConfirm"
      :title="t('cod_assegni.recon.collect.confirm_title')"
      :body="
        t('cod_assegni.recon.collect.confirm_body', {
          id: collectTarget?.id ?? '',
          date: collectDate,
        })
      "
      :confirm-label="t('cod_assegni.recon.collect.submit')"
      :cancel-label="t('cod_assegni.recon.cancel')"
      confirm-color="primary"
      :loading="saving"
      @confirm="doCollect"
    />

    <!-- Asignar a remesa -->
    <v-dialog v-model="assignOpen" max-width="460">
      <v-card>
        <v-card-title class="text-subtitle-1">{{
          t("cod_assegni.recon.assign.title")
        }}</v-card-title>
        <v-card-text>
          <div class="text-body-2 mb-3">
            {{
              t("cod_assegni.recon.selected", {
                count: selected.length,
                amount: money(selTotal),
              })
            }}
          </div>
          <v-text-field
            v-model="reportId"
            type="number"
            min="1"
            :label="t('cod_assegni.recon.assign.report_id')"
            density="comfortable"
            variant="outlined"
            hide-details
          />
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="assignOpen = false">{{
            t("cod_assegni.recon.cancel")
          }}</v-btn>
          <v-btn
            color="primary"
            :disabled="!isValidReportId(reportId)"
            @click="assignConfirm = true"
          >
            {{ t("cod_assegni.recon.assign.submit") }}
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
    <ConfirmDialog
      v-model="assignConfirm"
      :title="t('cod_assegni.recon.assign.confirm_title')"
      :body="
        t('cod_assegni.recon.assign.confirm_body', {
          count: selected.length,
          report: reportId,
        })
      "
      :confirm-label="t('cod_assegni.recon.assign.submit')"
      :cancel-label="t('cod_assegni.recon.cancel')"
      confirm-color="primary"
      :loading="saving"
      @confirm="doAssign"
    />

    <!-- Informe de pago al cliente -->
    <v-dialog v-model="reportOpen" max-width="760" scrollable>
      <v-card>
        <v-card-title class="text-subtitle-1">{{
          t("cod_assegni.recon.report.title")
        }}</v-card-title>
        <v-card-text>
          <v-progress-linear
            v-if="reportLoading"
            indeterminate
            :aria-label="t('cod_assegni.recon.report.loading')"
          />
          <v-alert
            v-if="reportError"
            type="error"
            variant="tonal"
            density="compact"
          >
            {{ reportError }}
          </v-alert>
          <template v-if="reportPreview">
            <div class="text-body-2 mb-2">
              <strong>{{ t("cod_assegni.recon.report.client") }}:</strong>
              {{ reportPreview.client.name }} ·
              <strong>{{ t("cod_assegni.recon.report.shipments") }}:</strong>
              {{ reportPreview.count }} ·
              <strong>{{ t("cod_assegni.recon.report.total") }}:</strong>
              {{ money(reportPreview.total) }}
            </div>
            <div class="text-body-2 font-weight-medium">
              {{ t("cod_assegni.recon.report.recipients") }}
            </div>
            <div class="text-caption mb-1">
              {{ t("cod_assegni.recon.report.recipients_hint") }}
            </div>
            <v-checkbox
              v-for="m in reportPreview.recipients"
              :key="m"
              v-model="reportRecipients"
              :value="m"
              :label="m"
              density="compact"
              hide-details
            />
            <div
              v-if="!reportRecipients.length"
              class="text-caption text-error mt-1"
            >
              {{ t("cod_assegni.recon.report.no_recipients") }}
            </div>
            <div class="text-body-2 font-weight-medium mt-3 mb-1">
              {{ t("cod_assegni.recon.report.preview") }}
            </div>
            <!-- La plantilla es editable: se muestra aislada, sin scripts ni acceso a la página. -->
            <iframe
              sandbox=""
              :srcdoc="reportPreview.body"
              :title="t('cod_assegni.recon.report.preview')"
              :style="{
                width: '100%',
                height: '320px',
                border: '1px solid #ccc',
                background: '#fff',
              }"
            />
          </template>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="reportOpen = false">{{
            t("cod_assegni.recon.cancel")
          }}</v-btn>
          <v-btn
            color="primary"
            :disabled="!reportPreview || !reportRecipients.length"
            @click="reportConfirm = true"
          >
            {{ t("cod_assegni.recon.report.submit") }}
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
    <ConfirmDialog
      v-model="reportConfirm"
      :title="t('cod_assegni.recon.report.confirm_title')"
      :body="
        t('cod_assegni.recon.report.confirm_body', {
          count: reportRecipients.length,
          shipments: reportPreview?.count ?? 0,
          amount: money(reportPreview?.total ?? 0),
        })
      "
      :confirm-label="t('cod_assegni.recon.report.submit')"
      :cancel-label="t('cod_assegni.recon.cancel')"
      confirm-color="primary"
      :loading="saving"
      @confirm="doCreateReport"
    />

    <!-- Exportar -->
    <v-dialog v-model="exportOpen" max-width="460">
      <v-card>
        <v-card-title class="text-subtitle-1">{{
          t("cod_assegni.recon.export.title")
        }}</v-card-title>
        <v-card-text>
          <v-text-field
            v-model="exportFrom"
            type="date"
            :label="t('cod_assegni.recon.filter.from')"
            density="comfortable"
            variant="outlined"
          />
          <v-text-field
            v-model="exportTo"
            type="date"
            :label="t('cod_assegni.recon.filter.to')"
            density="comfortable"
            variant="outlined"
          />
          <v-btn-toggle
            v-model="exportFormat"
            mandatory
            density="comfortable"
            color="primary"
          >
            <v-btn value="xlsx">XLSX</v-btn>
            <v-btn value="csv">CSV</v-btn>
          </v-btn-toggle>
          <v-alert
            v-if="exportError"
            type="error"
            variant="tonal"
            density="compact"
            class="mt-3"
          >
            {{ exportError }}
          </v-alert>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="exportOpen = false">{{
            t("cod_assegni.recon.cancel")
          }}</v-btn>
          <v-btn
            color="primary"
            :loading="exporting"
            :disabled="!exportFrom || !exportTo"
            @click="doExport"
          >
            {{ t("cod_assegni.recon.export.submit") }}
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </div>
</template>

<style scoped>
.cod-list {
  height: clamp(420px, 62vh, 760px);
}
</style>
