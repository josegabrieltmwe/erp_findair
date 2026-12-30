<template>
  <div class="mh-page">
    <CmSectionHeader
      :title="t('sections.message_history')"
      :subtitle="t('message_history.subtitle')"
    />

    <v-card class="pa-4 mb-4" variant="outlined">
      <div class="mh-filters">
        <v-text-field
          v-model="tipo"
          :label="t('message_history.filter_tipo')"
          density="compact"
          hide-details
          clearable
          style="max-width: 200px"
          @keyup.enter="applyFilters"
        />
        <v-select
          v-model="metodo"
          :items="channelItems"
          :label="t('message_history.filter_channel')"
          density="compact"
          hide-details
          clearable
          style="max-width: 200px"
          @update:model-value="applyFilters"
        />
        <v-select
          v-model="esito"
          :items="outcomeItems"
          :label="t('message_history.filter_outcome')"
          density="compact"
          hide-details
          clearable
          style="max-width: 200px"
          @update:model-value="applyFilters"
        />
        <v-text-field
          v-model="customer"
          :label="t('message_history.filter_customer')"
          density="compact"
          hide-details
          clearable
          inputmode="numeric"
          style="max-width: 160px"
          @keyup.enter="applyFilters"
        />
        <v-btn variant="tonal" :prepend-icon="mdiMagnify" @click="applyFilters">
          {{ t("message_history.search") }}
        </v-btn>
      </div>
    </v-card>

    <ListingDataView
      class="mh-list"
      :source="listSource"
      :headers="headers"
      :selected="[]"
      :sort-key-map="{}"
      mode="paginated"
      :selectable="false"
      :no-data-text="t('message_history.empty')"
    >
      <template #[`cell.insert_datetime`]="{ item }">{{ msg(item).insert_datetime }}</template>
      <template #[`cell.id_anagr`]="{ item }">#{{ msg(item).id_anagr }}</template>
      <template #[`cell.tipo`]="{ item }"><code>{{ msg(item).tipo }}</code></template>
      <template #[`cell.metodo`]="{ item }">{{ channelLabel(msg(item).metodo) }}</template>
      <template #[`cell.dest_msg`]="{ item }">
        <span class="mh-ellipsis">{{ msg(item).dest_msg || "—" }}</span>
      </template>
      <template #[`cell.descriz`]="{ item }">
        <span class="mh-ellipsis">{{ msg(item).descriz || "—" }}</span>
      </template>
      <template #[`cell.esito`]="{ item }">
        <v-chip size="x-small" variant="tonal" :color="outcomeColor(msg(item).esito)">
          {{ outcomeLabel(msg(item).esito) }}
        </v-chip>
      </template>
      <template #[`cell.file1_nome`]="{ item }">{{ msg(item).file1_nome || "—" }}</template>
      <template #[`cell.actions`]="{ item }">
        <v-btn
          size="small"
          variant="text"
          :prepend-icon="mdiEmailSyncOutline"
          :disabled="msg(item).esito === 'WRK'"
          @click="askResend(msg(item))"
        >
          {{ t("message_history.resend") }}
        </v-btn>
      </template>
    </ListingDataView>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { mdiEmailSyncOutline, mdiMagnify } from "@mdi/js";
import ListingDataView from "@shared/listing/ListingDataView.vue";
import { usePagedListSource } from "@shared/listing/usePagedListSource";
import type { DataTableHeader } from "@shared/listing/types";
import CmSectionHeader from "@shared/anagrafiche/components/CmSectionHeader.vue";
import { useToastStore } from "@shared/anagrafiche/stores/toast.store";
import { useConfirm } from "@shared/anagrafiche/composables/useConfirm";
import type {
  DocsstoryEsito,
  DocsstoryMetodo,
  DocsstoryRecord,
} from "@shared/services/docsstory.service";
import { messageHistoryService } from "../services/messageHistory.service";

const { t } = useI18n();
const toast = useToastStore();
const confirm = useConfirm();

const CHANNELS: DocsstoryMetodo[] = ["M", "S", "F", "C", "P"];
const OUTCOMES: DocsstoryEsito[] = ["WRK", "OK", "KO"];

const tipo = ref("");
const metodo = ref<DocsstoryMetodo | null>(null);
const esito = ref<DocsstoryEsito | null>(null);
const customer = ref("");

const page = ref(1);
const perPage = ref(25);
const items = ref<DocsstoryRecord[]>([]);
const total = ref(0);
const loading = ref(false);

// El API devuelve el id a veces como texto: el listado común necesita un id numérico.
const rows = computed(() => items.value.map((r) => ({ ...r, id: Number(r.id) })));
const pageModel = computed({
  get: () => page.value,
  set: (n: number) => {
    page.value = n;
    void load();
  },
});
const listSource = usePagedListSource<DocsstoryRecord>({
  rows,
  total,
  page: pageModel,
  perPage,
  loading,
  reload: load,
});

const headers = computed<DataTableHeader[]>(() => [
  { key: "insert_datetime", title: t("message_history.col_date"), width: 150, sortable: false },
  { key: "id_anagr", title: t("message_history.col_customer"), width: 90, sortable: false },
  { key: "tipo", title: t("message_history.col_type"), width: 120, sortable: false },
  { key: "metodo", title: t("message_history.col_channel"), width: 90, sortable: false },
  { key: "dest_msg", title: t("message_history.col_recipient"), sortable: false },
  { key: "descriz", title: t("message_history.col_description"), sortable: false },
  { key: "esito", title: t("message_history.col_outcome"), width: 110, sortable: false },
  { key: "file1_nome", title: t("message_history.col_file"), sortable: false },
  { key: "actions", title: "", width: 140, sortable: false },
]);

const channelItems = computed(() =>
  CHANNELS.map((v) => ({ value: v, title: channelLabel(v) })),
);
const outcomeItems = computed(() =>
  OUTCOMES.map((v) => ({ value: v, title: outcomeLabel(v) })),
);

function msg(item: unknown): DocsstoryRecord {
  return listSource.rowOf((item as { id: number }).id) as DocsstoryRecord;
}
function channelLabel(m: DocsstoryMetodo): string {
  return CHANNELS.includes(m) ? t(`message_history.ch_${m}`) : String(m);
}
function outcomeLabel(e: DocsstoryEsito): string {
  return OUTCOMES.includes(e) ? t(`message_history.outcome_${e}`) : String(e);
}
function outcomeColor(e: DocsstoryEsito): string | undefined {
  if (e === "OK") return "success";
  if (e === "KO") return "error";
  return "warning";
}

function applyFilters(): void {
  page.value = 1;
  void load();
}

async function load(): Promise<void> {
  loading.value = true;
  try {
    const idAnagr = Number(customer.value);
    const r = await messageHistoryService.list({
      tipo: tipo.value || undefined,
      metodo: metodo.value ?? undefined,
      esito: esito.value ?? undefined,
      id_anagr: Number.isFinite(idAnagr) && idAnagr > 0 ? idAnagr : undefined,
      page: page.value,
      limit: perPage.value,
    });
    items.value = r.data ?? [];
    total.value = r.total ?? items.value.length;
  } catch (e) {
    toast.error(e instanceof Error ? e.message : t("message_history.load_failed"));
  } finally {
    loading.value = false;
  }
}

async function askResend(row: DocsstoryRecord): Promise<void> {
  const ok = await confirm.ask({
    title: t("message_history.resend_title"),
    message: t("message_history.resend_confirm", { dest: row.dest_msg || `#${row.id_anagr}` }),
    confirmLabel: t("message_history.resend"),
  });
  if (!ok) return;
  try {
    await messageHistoryService.resend(Number(row.id));
    toast.success(t("message_history.resend_done"));
    await load();
  } catch (e) {
    toast.error(e instanceof Error ? e.message : t("message_history.resend_failed"));
  }
}

onMounted(load);
</script>

<style scoped>
.mh-page {
  display: flex;
  flex-direction: column;
  min-height: 0;
}
.mh-page > * {
  flex: 0 0 auto;
}
.mh-filters {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
  align-items: center;
}
.mh-list {
  height: clamp(360px, 62vh, 720px);
}
.mh-ellipsis {
  display: inline-block;
  max-width: 280px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  vertical-align: bottom;
}
</style>
