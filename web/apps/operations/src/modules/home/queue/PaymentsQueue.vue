<template>
  <v-alert v-if="source.error" type="error" variant="tonal" density="compact">
    {{ source.error }}
    <template #append>
      <v-btn variant="text" size="small" @click="source.refresh()">{{ t("common.retry") }}</v-btn>
    </template>
  </v-alert>

  <p v-if="!countsRows" class="text-caption text-medium-emphasis mb-2">{{ t("home.queue.overdue_note") }}</p>

  <ListingDataView
    :source="source"
    :headers="headers"
    :selected="selected"
    :selectable="caps.canCollect"
    mode="paginated"
    :sort-key-map="{}"
    @update:selected="(v) => (selected = v as PaymentRow[])"
  >
    <template #bulk-actions="{ selectedIds }">
      <v-btn
        v-if="caps.canCollect"
        size="small"
        variant="tonal"
        prepend-icon="mdi-cash-check"
        :disabled="selectedIds.length === 0"
        data-testid="home-queue-action-collect"
        @click="collectOpen = true"
      >
        {{ t("payments.list.collect_selected", { count: selectedIds.length }) }}
      </v-btn>
    </template>
    <template #[`cell.numero`]="{ item }">{{ row(item).numero }}<div class="text-caption">{{ row(item).data_fattura }}</div></template>
    <template #[`cell.cliente`]="{ item }">{{ row(item).rag_soc }}</template>
    <template #[`cell.due`]="{ item }">{{ row(item).scadenza }}</template>
    <template #[`cell.overdue`]="{ item }">{{ row(item).days_overdue }}</template>
    <template #[`cell.amount`]="{ item }">{{ money(row(item)) }}</template>
  </ListingDataView>

  <BulkCollectDialog v-model="collectOpen" :rows="selected" @collected="refresh" />
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import ListingDataView from "@shared/listing/ListingDataView.vue";
import { paymentsApi } from "../../payments/services/payments.service";
import BulkCollectDialog from "../../payments/components/BulkCollectDialog.vue";
import { capabilities } from "../../payments/env";
import type { PaymentRow, PaymentStatop } from "../../payments/types";
import type { TodayTile } from "@shared/dashboard/today_catalog";
import { useQueueSource } from "./useQueueSource";
import { useQueueCopilot } from "./useQueueCopilot";

/** `countsRows`: quien la abre cuenta plazos, no clientes, y la nota sobra. */
const props = defineProps<{ tile: TodayTile; countsRows?: boolean }>();
const emit = defineEmits<{ changed: [] }>();
const { t, locale } = useI18n();
const caps = capabilities();

const source = useQueueSource<PaymentRow>(async (page, perPage) => {
  const statop = props.tile.link.query.statop as PaymentStatop;
  // Como el listado: «vencidas» son solo cobros a clientes (tipo A), no pagos a proveedores.
  const res = await paymentsApi.list({ statop, tipo: "A" }, { page, perPage });
  return { rows: res.rows, total: res.total };
});

const selected = ref<PaymentRow[]>([]);
useQueueCopilot(source, selected);
const collectOpen = ref(false);
const row = (x: unknown) => x as PaymentRow;
const money = (r: PaymentRow) =>
  new Intl.NumberFormat(locale.value, { style: "currency", currency: r.valuta_sigla || "EUR" }).format(r.importo);

const headers = computed(() => [
  { title: t("home.queue.invoice"), key: "numero", sortable: false, width: 120 },
  { title: t("listing.headers.client"), key: "cliente", sortable: false },
  { title: t("home.queue.due"), key: "due", sortable: false, width: 120 },
  { title: t("home.queue.days"), key: "overdue", sortable: false, width: 80 },
  { title: t("home.queue.amount"), key: "amount", sortable: false, numeric: true },
]);

async function refresh(): Promise<void> {
  selected.value = [];
  await source.refresh();
  emit("changed");
}
</script>
