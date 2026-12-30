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
    @row-click="(r) => router.push({ name: 'crm-detail', params: { id: String((r as CrmPratica).id) } })"
  >
    <template #[`cell.id`]="{ item }">#{{ row(item).id }}</template>
    <template #[`cell.cliente`]="{ item }">{{ row(item).cliente_rag_soc || row(item).id_anagrafica }}</template>
    <template #[`cell.oggetto`]="{ item }">{{ row(item).oggetto }}</template>
    <template #[`cell.opened`]="{ item }">{{ date(row(item).data_open) }}</template>
    <template #[`cell.next`]="{ item }">{{ date(row(item).data_next) }}</template>
  </ListingDataView>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useRouter } from "vue-router";
import { useI18n } from "vue-i18n";
import ListingDataView from "@shared/listing/ListingDataView.vue";
import type { TodayTile } from "@shared/dashboard/today_catalog";
import { crmService, type CrmListFilters } from "../../crm/services/crm.service";
import type { CrmPratica } from "../../crm/types";
import { useQueueSource } from "./useQueueSource";

const props = defineProps<{ tile: TodayTile }>();
const { t, locale } = useI18n();
const router = useRouter();

const source = useQueueSource<CrmPratica>(async (page, perPage) => {
  const res = await crmService.list(props.tile.link.query as CrmListFilters, page, perPage);
  return { rows: res.items, total: res.total };
});

const row = (x: unknown) => x as CrmPratica;
const date = (v: string | null) => (v && !v.startsWith("0000") ? new Date(v.replace(" ", "T")).toLocaleDateString(locale.value) : "—");

const headers = computed(() => [
  { title: t("listing.headers.id"), key: "id", sortable: false, width: 90 },
  { title: t("listing.headers.client"), key: "cliente", sortable: false },
  { title: t("crm.list.oggetto"), key: "oggetto", sortable: false },
  { title: t("crm.list.data_open"), key: "opened", sortable: false, width: 120 },
  { title: t("crm.list.data_next"), key: "next", sortable: false, width: 120 },
]);
</script>
