<template>
  <v-alert v-if="source.error" type="error" variant="tonal" density="compact">
    {{ source.error }}
    <template #append>
      <v-btn variant="text" size="small" @click="source.refresh()">{{ t("common.retry") }}</v-btn>
    </template>
  </v-alert>

  <ListingDataView
    :source="source"
    :headers="headers"
    :selected="selected"
    mode="paginated"
    :sort-key-map="{}"
    :active-row-id="panel ? openId ?? null : viewId"
    @update:selected="(v) => (selected = v as ShipmentListRow[])"
    @row-click="(r) => openRow((r as ShipmentListRow).id)"
  >
    <template #bulk-actions="{ selectedIds }">
      <v-btn
        v-for="a in offered"
        :key="a"
        size="small"
        variant="tonal"
        :prepend-icon="BULK_ACTION_ICONS[a]"
        :disabled="selectedIds.length === 0"
        :loading="bulkRun.busy.value"
        :data-testid="`home-queue-action-${a}`"
        @click="run(a)"
      >
        {{ t(`listing.bulk.act.${a}`) }}
      </v-btn>
    </template>
    <template #[`cell.id`]="{ item }">#{{ row(item).id }}<div class="text-caption">{{ row(item).awb }}</div></template>
    <template #[`cell.cliente`]="{ item }">
      {{ row(item).cliente || "—" }}
      <div><OverdueBadge :amounts="overdue[String(row(item).id_cliente)]" /></div>
    </template>
    <template #[`cell.route`]="{ item }">
      {{ place(row(item).origin) }} → {{ place(row(item).destination) }}
      <div class="text-caption text-medium-emphasis">{{ row(item).destination.name }}</div>
    </template>
    <template #[`cell.servizio`]="{ item }">
      {{ row(item).servizio }}
      <div class="text-caption text-medium-emphasis">{{ row(item).supplier?.name }}</div>
    </template>
    <template #[`cell.created`]="{ item }">{{ date(row(item).dates.created) }}</template>
    <template #[`cell.cost`]="{ item }">{{ row(item).cost ? money(row(item).cost!.amount) : "—" }}</template>
    <template #[`cell.status`]="{ item }">
      <v-chip size="x-small">{{ row(item).status.label }}</v-chip>
      <v-chip v-if="row(item).incomplete" size="x-small" color="warning" class="ml-1">{{ t("home.queue.incomplete") }}</v-chip>
    </template>
  </ListingDataView>

  <ShipmentDetailOverlay v-if="!panel" :model-value="viewId !== null" :view-id="viewId" @update:model-value="onOverlay" />

  <SendAwbEmailDialog v-model="emailOpen" :count="selected.length" @pick="onEmail" />
  <SendLdvMittenteDialog v-model="ldvOpen" :ids="ldvIds" @sent="onSent" />
  <CreatePreseDialog v-model="preseOpen" :candidates="candidates" @changed="refresh" @send-ldv="onPreseSendLdv" />
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import ListingDataView from "@shared/listing/ListingDataView.vue";
import type { DataTableHeader } from "@shared/listing/types";
import { useBulkRun } from "@shared/listing/useBulkRun";
import { useConfirmStore } from "@shared/anagrafiche/stores/confirm.store";
import type { TodayTile } from "@shared/dashboard/today_catalog";
import { useToastStore } from "@shipment/stores/toast.store";
import { shipmentListService, type ShipmentListRow } from "@shipment/services/shipment.service";
import { buildShipmentListQuery, parseShipmentListQuery } from "@shipment/stores/shipment_list.store";
import { labelShareService, type LabelShareFormat, type LabelShareGrouping } from "@shipment/services/label_share.service";
import { BULK_ACTION_ICONS, bulkReasonLabel, bulkRunner } from "@shipment/services/bulkRunner";
import type { ShipmentBulkActionId } from "@shipment/listing/shipment-work-views";
import ShipmentDetailOverlay from "@shipment/components/shipment/ShipmentDetailOverlay.vue";
import SendAwbEmailDialog from "@shipment/components/shipment/listing/SendAwbEmailDialog.vue";
import SendLdvMittenteDialog from "@shipment/components/shipment/listing/SendLdvMittenteDialog.vue";
import CreatePreseDialog from "@shipment/components/shipment/listing/CreatePreseDialog.vue";
import { queueActions, tileQuery } from "./queue_catalog";
import { useQueueSource } from "./useQueueSource";
import { useQueueCopilot } from "./useQueueCopilot";
import { useOverdueBalances } from "./useOverdueBalances";
import OverdueBadge from "./OverdueBadge.vue";

/** `actions`: el cockpit ofrece acciones en colas que «Hoy» no tiene. */
/** `panel`: quien la aloja enseña la ficha al lado; la cola solo avisa de qué fila se pidió. */
const props = defineProps<{ tile: TodayTile; actions?: readonly ShipmentBulkActionId[]; panel?: boolean; openId?: number | null }>();
const emit = defineEmits<{ changed: []; open: [id: number] }>();
const { t, te, locale } = useI18n();
const tr = (key: string, params?: Record<string, unknown>) => t(key, params ?? {}) as string;
const toasts = useToastStore();
const confirm = useConfirmStore();

const source = useQueueSource<ShipmentListRow>(async (page, perPage) => {
  const state = parseShipmentListQuery(tileQuery(props.tile));
  const res = await shipmentListService.fetch(buildShipmentListQuery({ ...state, page, per_page: perPage }));
  if (res.error) throw new Error(res.message ?? t("errors.load"));
  return { rows: res.data, total: res.pagination.total };
});
const overdue = useOverdueBalances(() => (source.rows as ShipmentListRow[]).map((r) => r.id_cliente));

const selected = ref<ShipmentListRow[]>([]);
useQueueCopilot(source, selected);
const viewId = ref<number | null>(null);
function openRow(id: number): void {
  if (props.panel) emit("open", id);
  else viewId.value = id;
}
/** Para releer cuando la ficha del panel cambia el registro. */
defineExpose({ refresh: () => source.refresh() });
const offered = computed(() => queueActions(props.tile, props.actions));

const headers = computed<DataTableHeader[]>(() => [
  { title: t("listing.headers.id"), key: "id", sortable: false, width: 140 },
  { title: t("listing.headers.client"), key: "cliente", sortable: false },
  { title: t("home.queue.route"), key: "route", sortable: false },
  { title: t("home.queue.service"), key: "servizio", sortable: false },
  { title: t("listing.headers.created"), key: "created", sortable: false, width: 110 },
  // El API solo manda el coste a quien puede verlo.
  ...(source.rows.some((r) => r.cost !== undefined)
    ? [{ title: t("listing.shipment.headers.cost"), key: "cost", sortable: false, numeric: true }]
    : []),
  { title: t("listing.headers.status"), key: "status", sortable: false },
]);

const row = (x: unknown) => x as ShipmentListRow;
const place = (p: { city: string; country: string }) => [p.city, p.country && `(${p.country})`].filter(Boolean).join(" ") || "—";
const date = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(locale.value) : "—");
const money = (n: number) => new Intl.NumberFormat(locale.value, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);

/** Tras una acción: releer la cola y avisar a la home para que rehaga los contadores. */
async function refresh(): Promise<void> {
  await source.refresh();
  emit("changed");
}

const bulkRun = useBulkRun<ShipmentListRow>({
  rows: () => source.rows,
  selected,
  t: tr,
  confirm: (o) => confirm.ask(o),
  toast: (kind, message) => toasts.push(kind, message),
  describe: (r) => `#${r.id} · ${r.cliente ?? ""}`.trim(),
  reasonLabel: bulkReasonLabel(tr, te),
  afterApplied: refresh,
});

const messages = {
  successMessage: (n: number) => tr("listing.bulk.done", { count: n }),
  skippedMessage: (done: number, skipped: number) => tr("listing.bulk.done_skipped", { done, skipped }),
};

const emailOpen = ref(false);
const preseOpen = ref(false);
const ldvOpen = ref(false);
const ldvIds = ref<number[]>([]);
const candidates = computed(() =>
  selected.value.map((r) => ({ id: r.id, awb: r.awb, ...(r as { presa_fornitore?: string; presa_stato?: string }) })),
);

function run(action: ShipmentBulkActionId): void {
  if (action === "send_label_email") {
    emailOpen.value = true;
  } else if (action === "create_prese") {
    preseOpen.value = true;
  } else if (action === "send_ldv_mittente") {
    ldvIds.value = selected.value.map((r) => r.id);
    ldvOpen.value = true;
  } else {
    const call = bulkRunner(action);
    if (call) void bulkRun.execute({ label: tr(`listing.bulk.act.${action}`), run: call, failedMessage: tr("listing.bulk.failed"), ...messages });
  }
}

function onEmail(p: { recipients: string[]; cc: string[]; format: LabelShareFormat; grouping: LabelShareGrouping }): void {
  emailOpen.value = false;
  void bulkRun.execute({
    label: tr("listing.bulk.act.send_label_email"),
    run: (ids) => labelShareService.sendBulk(ids, p.recipients, p.cc, p.format, p.grouping, "courier_label"),
    failedMessage: tr("listing.bulk.failed"),
    ...messages,
  });
}

function onPreseSendLdv(ids: number[]): void {
  ldvIds.value = ids;
  ldvOpen.value = true;
}

async function onSent(applied: number[]): Promise<void> {
  if (applied.length) toasts.push("success", tr("listing.bulk.done", { count: applied.length }));
  selected.value = selected.value.filter((r) => !applied.includes(r.id));
  await refresh();
}

/** La ficha puede haber cambiado el envío: al cerrarla se relee la cola. */
function onOverlay(open: boolean): void {
  if (open) return;
  viewId.value = null;
  void refresh();
}
</script>
