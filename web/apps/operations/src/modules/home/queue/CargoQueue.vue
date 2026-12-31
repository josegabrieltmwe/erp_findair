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
    :selected="[]"
    mode="paginated"
    :sort-key-map="{}"
    :selectable="false"
    :active-row-id="panel ? openId ?? null : viewId"
    @row-click="(r) => openRow((r as CargoListRow).id)"
  >
    <template #[`cell.id`]="{ item }">#{{ row(item).id }}<div class="text-caption">{{ row(item).awb }}</div></template>
    <template #[`cell.cliente`]="{ item }">
      {{ row(item).cliente || "—" }}<div class="text-caption">{{ row(item).rif_cliente }}</div>
      <div><OverdueBadge :amounts="overdue[String(row(item).id_cliente)]" /></div>
    </template>
    <template #[`cell.route`]="{ item }">{{ place(row(item).origin) }} → {{ place(row(item).destination) }}</template>
    <template #[`cell.airline`]="{ item }">{{ row(item).airline?.name || "—" }}</template>
    <template #[`cell.created`]="{ item }">{{ date(row(item).dates.created) }}</template>
    <template #[`cell.status`]="{ item }"><v-chip size="x-small">{{ row(item).status.label }}</v-chip></template>
  </ListingDataView>

  <CargoDetailOverlay v-if="!panel" :model-value="viewId !== null" :view-id="viewId" @update:model-value="onOverlay" />
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import ListingDataView from "@shared/listing/ListingDataView.vue";
import type { TodayTile } from "@shared/dashboard/today_catalog";
import { cargoListService, type CargoListRow } from "@cargo/services/cargo.service";
import { buildCargoListQuery, parseCargoListQuery } from "@cargo/stores/cargo_list.store";
import CargoDetailOverlay from "@cargo/components/cargo/CargoDetailOverlay.vue";
import { tileQuery } from "./queue_catalog";
import { useQueueSource } from "./useQueueSource";
import { useOverdueBalances } from "./useOverdueBalances";
import OverdueBadge from "./OverdueBadge.vue";

/** `panel`: quien la aloja enseña la ficha al lado; la cola solo avisa de qué fila se pidió. */
const props = defineProps<{ tile: TodayTile; panel?: boolean; openId?: number | null }>();
const emit = defineEmits<{ changed: []; open: [id: number] }>();
const { t, locale } = useI18n();

const source = useQueueSource<CargoListRow>(async (page, perPage) => {
  const state = parseCargoListQuery(tileQuery(props.tile));
  const res = await cargoListService.fetch(buildCargoListQuery({ ...state, page, per_page: perPage }));
  if ((res as { error?: boolean }).error) throw new Error((res as { message?: string }).message ?? t("errors.load"));
  return { rows: res.data, total: res.pagination.total };
});
const overdue = useOverdueBalances(() => (source.rows as CargoListRow[]).map((r) => r.id_cliente));

const viewId = ref<number | null>(null);
function openRow(id: number): void {
  if (props.panel) emit("open", id);
  else viewId.value = id;
}
/** Para releer cuando la ficha del panel cambia el registro. */
defineExpose({ refresh: () => source.refresh() });
const row = (x: unknown) => x as CargoListRow;
const place = (p: { city: string; country: string }) => [p.city, p.country && `(${p.country})`].filter(Boolean).join(" ") || "—";
const date = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(locale.value) : "—");

const headers = computed(() => [
  { title: t("listing.headers.id"), key: "id", sortable: false, width: 140 },
  { title: t("listing.headers.client"), key: "cliente", sortable: false },
  { title: t("home.queue.route"), key: "route", sortable: false },
  { title: t("home.queue.airline"), key: "airline", sortable: false },
  { title: t("listing.headers.created"), key: "created", sortable: false, width: 110 },
  { title: t("listing.headers.status"), key: "status", sortable: false },
]);

/** La ficha puede haber cambiado la expedición: al cerrarla se relee la cola. */
async function onOverlay(open: boolean): Promise<void> {
  if (open) return;
  viewId.value = null;
  await source.refresh();
  emit("changed");
}
</script>
