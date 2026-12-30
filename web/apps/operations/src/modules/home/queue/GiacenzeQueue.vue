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
    :active-row-id="editing?.id ?? null"
    @update:selected="(v) => (selected = v as Giacenza[])"
    @row-click="(r) => (editing = r as Giacenza)"
  >
    <template #bulk-actions="{ selectedIds }">
      <v-btn
        size="small"
        variant="tonal"
        prepend-icon="mdi-check-circle-outline"
        :disabled="selectedIds.length === 0"
        :loading="closing"
        data-testid="home-queue-action-close"
        @click="closeSelected"
      >
        {{ t("giacenze.giacenze.bulk.close") }}
      </v-btn>
    </template>
    <template #[`cell.shipment`]="{ item }">#{{ row(item).id_spedizione }}</template>
    <template #[`cell.client`]="{ item }">{{ row(item).cliente_rag_soc || "—" }}</template>
    <template #[`cell.tracking`]="{ item }">{{ row(item).tracking_descr || row(item).descriz || "—" }}</template>
    <template #[`cell.opened`]="{ item }">{{ date(row(item).data_open) }}</template>
    <template #[`cell.days`]="{ item }">{{ row(item).giacenza_gg ?? "—" }}</template>
  </ListingDataView>

  <GiacenzaEditDialog
    :model-value="editing !== null"
    :giacenza="editing"
    @update:model-value="editing = null"
    @changed="refresh"
    @next="openNext"
  />
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import ListingDataView from "@shared/listing/ListingDataView.vue";
import { useConfirmStore } from "@shared/anagrafiche/stores/confirm.store";
import { useToastStore } from "@shared/anagrafiche/stores/toast.store";
import type { TodayTile } from "@shared/dashboard/today_catalog";
import { giacenzeService } from "../../giacenze/services/giacenze.service";
import { closeMany } from "../../giacenze/services/closeMany";
import GiacenzaEditDialog from "../../giacenze/components/GiacenzaEditDialog.vue";
import { queueFilters, queueFromIndicator } from "../../giacenze/queues";
import { emptyFilters, type Giacenza } from "../../giacenze/types";
import { useQueueSource } from "./useQueueSource";
import { useQueueCopilot } from "./useQueueCopilot";

const props = defineProps<{ tile: TodayTile }>();
const emit = defineEmits<{ changed: [] }>();
const { t, locale } = useI18n();
const confirm = useConfirmStore();
const toast = useToastStore();

const source = useQueueSource<Giacenza>(async (page, perPage) => {
  const queue = queueFromIndicator(props.tile.link.query.indicator);
  if (!queue) throw new Error(t("errors.load"));
  const res = await giacenzeService.list({ ...emptyFilters(), ...queueFilters(queue) }, page, perPage);
  return { rows: res.data, total: res.pagination.total };
});

const selected = ref<Giacenza[]>([]);
useQueueCopilot(source, selected);
const editing = ref<Giacenza | null>(null);
const closing = ref(false);
const row = (x: unknown) => x as Giacenza;
const date = (v: string | null) => (v ? new Date(v).toLocaleDateString(locale.value) : "—");

const headers = computed(() => [
  { title: t("home.queue.shipment"), key: "shipment", sortable: false },
  { title: t("listing.headers.client"), key: "client", sortable: false },
  { title: t("listing.headers.status"), key: "tracking", sortable: false },
  { title: t("home.queue.opened"), key: "opened", sortable: false },
  { title: t("home.queue.days"), key: "days", sortable: false, width: 80 },
]);

async function refresh(): Promise<void> {
  await source.refresh();
  emit("changed");
}

function openNext(id: number): void {
  const at = source.rows.findIndex((r) => r.id === id);
  editing.value = source.rows[at + 1] ?? null;
}

async function closeSelected(): Promise<void> {
  const ids = selected.value.map((r) => r.id);
  const ok = await confirm.ask({
    title: t("giacenze.giacenze.bulk.close"),
    message: t("giacenze.giacenze.bulk.closeConfirm", { count: ids.length }),
    confirmLabel: t("giacenze.giacenze.closeHold"),
  });
  if (!ok) return;
  closing.value = true;
  const failed = await closeMany(ids);
  closing.value = false;
  selected.value = selected.value.filter((r) => failed.includes(r.id));
  if (failed.length) {
    toast.error(t("giacenze.giacenze.bulk.partial", { ok: ids.length - failed.length, failed: failed.length, ids: failed.join(", ") }));
  } else {
    toast.success(t("giacenze.giacenze.bulk.done", { count: ids.length }));
  }
  await refresh();
}
</script>
