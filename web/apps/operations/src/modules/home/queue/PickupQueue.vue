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
    @update:selected="(v) => (selected = v as Pickup[])"
    @row-click="(r) => (editing = r as Pickup)"
  >
    <template #bulk-actions="{ selectedIds }">
      <v-btn
        size="small"
        variant="tonal"
        prepend-icon="mdi-account-switch"
        :disabled="selectedIds.length === 0"
        data-testid="home-queue-action-assign"
        @click="assignOpen = true"
      >
        {{ t("pickup.list.bulk_assign") }}
      </v-btn>
    </template>
    <template #[`cell.id`]="{ item }">{{ row(item).id }}</template>
    <template #[`cell.data`]="{ item }">{{ row(item).data }}</template>
    <template #[`cell.sede`]="{ item }">{{ row(item).sede?.label || row(item).id_sede }}</template>
    <template #[`cell.address`]="{ item }">{{ pickupAddress(row(item))?.line ?? "—" }}</template>
    <template #[`cell.n_colli`]="{ item }">{{ row(item).n_colli ?? "—" }}</template>
    <template #[`cell.peso`]="{ item }">{{ row(item).peso ?? "—" }}</template>
  </ListingDataView>

  <PickupEditDialog :model-value="editing !== null" :pickup="editing" @update:model-value="editing = null" @saved="onSaved" />
  <DriverAssignDialog v-model="assignOpen" :pickup="null" :pickup-ids="selected.map((p) => p.id)" :date="today" @changed="refresh" />
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import ListingDataView from "@shared/listing/ListingDataView.vue";
import { todayLocal } from "@shared/utils/date";
import { pickupsService } from "../../pickup/services/pickups.service";
import PickupEditDialog from "../../pickup/components/PickupEditDialog.vue";
import DriverAssignDialog from "../../pickup/components/DriverAssignDialog.vue";
import { pickupAddress, queueFilters } from "../../pickup/logic";
import type { Pickup } from "../../pickup/types";
import { useQueueSource } from "./useQueueSource";
import { useQueueCopilot } from "./useQueueCopilot";

const emit = defineEmits<{ changed: [] }>();
const { t } = useI18n();
const today = todayLocal();

const source = useQueueSource<Pickup>(async (page, perPage) => {
  const res = await pickupsService.list(queueFilters("to_assign", today), page, perPage);
  return { rows: res.data, total: res.pagination.total };
});

const selected = ref<Pickup[]>([]);
useQueueCopilot(source, selected);
const editing = ref<Pickup | null>(null);
const assignOpen = ref(false);
const row = (x: unknown) => x as Pickup;

const headers = computed(() => [
  { title: t("pickup.list.col.id"), key: "id", width: 70, sortable: false },
  { title: t("pickup.list.col.data"), key: "data", sortable: false },
  { title: t("pickup.list.col.sede"), key: "sede", sortable: false },
  { title: t("pickup.list.col.address"), key: "address", sortable: false },
  { title: t("pickup.list.col.colli"), key: "n_colli", sortable: false },
  { title: t("pickup.list.col.peso"), key: "peso", sortable: false },
]);

async function refresh(): Promise<void> {
  selected.value = [];
  await source.refresh();
  emit("changed");
}

async function onSaved(): Promise<void> {
  editing.value = null;
  await refresh();
}
</script>
