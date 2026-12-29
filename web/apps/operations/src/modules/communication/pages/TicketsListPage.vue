<script setup lang="ts">
import {
  computed,
  onActivated,
  onDeactivated,
  onMounted,
  onUnmounted,
  ref,
} from "vue";
import { useRouter } from "vue-router";
import { useI18n } from "vue-i18n";
import { storeToRefs } from "pinia";
import ListingDataView from "@shared/listing/ListingDataView.vue";
import { usePagedListSource } from "@shared/listing/usePagedListSource";

import { useCommunicationStore } from "../stores/communication.store";
import { useCommStream } from "../composables/useCommStream";
import NewTicketDialog from "../components/NewTicketDialog.vue";
import type { Conversation, ConversationStatusFilter } from "../types";

const store = useCommunicationStore();
const router = useRouter();
const { t } = useI18n();

const showNewTicket = ref(false);
const search = ref("");

// Listado común (ListingDataView) sobre el estado paginado del store.
const { items, total, page, perPage, loadingList } = storeToRefs(store);
const pageModel = computed({
  get: () => page.value,
  set: (n: number) => void store.setPage(n),
});
const listSource = usePagedListSource<Conversation>({
  rows: items,
  total,
  page: pageModel,
  perPage,
  loading: loadingList,
  reload: () => store.fetchList(),
});
/** Conversación original de una fila del listado (su id es posicional). */
function conv(item: { id: number }): Conversation {
  return listSource.rowOf(item.id) as Conversation;
}

const headers = computed(() => [
  { title: t("communication.list.subject"), key: "subject" },
  { title: t("communication.list.contact"), key: "contact", width: 180 },
  { title: t("communication.list.opened_at"), key: "opened_at", width: 110 },
  {
    title: t("communication.list.status"),
    key: "is_open",
    width: 100,
    align: "center" as const,
  },
  {
    title: "",
    key: "unread_count",
    width: 60,
    sortable: false,
    align: "center" as const,
  },
]);

function fmtDate(v: string | null | undefined): string {
  if (!v) return "";
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString();
}

function openThread(row: { id: number }): void {
  const idNum = conv(row).id.split(":")[1];
  router.push({ name: "communication-thread", params: { id: idNum } });
}

function onCreated(conversation: Conversation): void {
  const idNum = conversation.id.split(":")[1];
  router.push({ name: "communication-thread", params: { id: idNum } });
}

function refresh(): void {
  void store.setSearch(search.value);
}

function onStatusChange(next: ConversationStatusFilter): void {
  void store.setStatus(next);
}

const { start, stop } = useCommStream({
  onMessageCreated: store.applyMessageCreated,
  onUnreadChanged: store.applyUnreadChanged,
  onConversationClosed: store.applyConversationClosed,
  // Sin tiempo real en el servidor (501) la página se refresca sola cada 30 s.
  poll: () => (isActive ? store.fetchList({ silent: true }) : undefined),
});

let hasMountedOnce = false;
// KeepAlive: fuera de la pantalla no se refresca la lista.
let isActive = true;
onDeactivated(() => {
  isActive = false;
});

onMounted(() => {
  hasMountedOnce = true;
  void store.fetchList();
  void start();
});

// KeepAlive (ver OperationsShell.vue KEEP_ALIVE_INCLUDE): volver del hilo no
// remonta esta página — igual que CrmListPage.
onActivated(() => {
  isActive = true;
  if (!hasMountedOnce) return;
  void store.fetchList();
});

onUnmounted(stop);
</script>

<template>
  <div class="communication-list pa-4">
    <div class="d-flex align-center mb-4">
      <h2 class="text-h5">{{ t("communication.list.title") }}</h2>
      <v-chip
        v-if="store.unreadTotal > 0"
        class="ml-3"
        color="error"
        size="small"
        label
      >
        {{ t("communication.list.unread_total", { n: store.unreadTotal }) }}
      </v-chip>
      <v-spacer />
      <v-btn
        color="primary"
        prepend-icon="mdi-plus"
        @click="showNewTicket = true"
      >
        {{ t("communication.list.new_ticket") }}
      </v-btn>
    </div>

    <v-card>
      <v-card-text>
        <div class="d-flex flex-wrap ga-3 mb-2">
          <v-text-field
            v-model="search"
            :label="t('communication.list.search')"
            density="compact"
            variant="outlined"
            hide-details
            clearable
            style="max-width: 280px"
            @keyup.enter="refresh"
            @click:clear="refresh"
          >
            <template #append-inner>
              <v-icon
                icon="mdi-magnify"
                style="cursor: pointer"
                @click="refresh"
              />
            </template>
          </v-text-field>
          <v-select
            :model-value="store.filters.status ?? 'open'"
            :items="[
              { title: t('communication.status.open'), value: 'open' },
              { title: t('communication.status.closed'), value: 'closed' },
              { title: t('communication.status.all'), value: 'all' },
            ]"
            :label="t('communication.list.status')"
            density="compact"
            variant="outlined"
            hide-details
            style="max-width: 180px"
            @update:model-value="onStatusChange"
          />
        </div>
      </v-card-text>

      <ListingDataView
        class="tk-list"
        :source="listSource"
        :headers="headers"
        mode="paginated"
        :selected="[]"
        :selectable="false"
        :sort-key-map="{}"
        :no-data-text="t('common.noData')"
        @row-click="openThread"
      >
        <template #[`cell.subject`]="{ item }">
          <span class="font-weight-medium">{{
            conv(item).subject || `#${conv(item).id}`
          }}</span>
          <div class="text-caption text-medium-emphasis">
            {{ conv(item).last_message?.body_preview ?? "" }}
          </div>
        </template>

        <template #[`cell.contact`]="{ item }">
          {{ conv(item).contact?.name ?? "" }}
        </template>

        <template #[`cell.opened_at`]="{ item }">
          {{ fmtDate(conv(item).opened_at) }}
        </template>

        <template #[`cell.is_open`]="{ item }">
          <v-chip
            :color="conv(item).is_open ? 'success' : 'grey'"
            size="small"
            label
          >
            {{
              conv(item).is_open
                ? t("communication.status.open")
                : t("communication.status.closed")
            }}
          </v-chip>
        </template>

        <template #[`cell.unread_count`]="{ item }">
          <v-badge
            v-if="conv(item).unread_count > 0"
            :content="conv(item).unread_count"
            color="error"
            inline
          />
        </template>
      </ListingDataView>
    </v-card>

    <NewTicketDialog v-model="showNewTicket" @created="onCreated" />
  </div>
</template>

<style scoped>
.communication-list {
  display: flex;
  flex-direction: column;
}
.communication-list > * {
  flex: 0 0 auto;
}
.tk-list {
  height: clamp(420px, 62vh, 760px);
}
</style>
