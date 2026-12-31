<template>
  <div class="fh" data-testid="ficha-header">
    <!-- Modal: anterior / siguiente sobre el listado. Página: volver al listado. -->
    <div v-if="mode === 'modal' && navigator" class="fh-nav">
      <v-btn
        icon="mdi-chevron-left"
        size="small"
        variant="text"
        :disabled="!navigator.hasPrev.value"
        :title="t('shipment.overlay.prev')"
        @click="navigator.goPrev()"
      />
      <span class="fh-pos">
        <template v-if="navigator.index.value >= 0">
          {{ navigator.index.value + 1 }} /
          {{ navigator.total.value || navigator.cached.value }}
        </template>
      </span>
      <v-btn
        icon="mdi-chevron-right"
        size="small"
        variant="text"
        :disabled="!navigator.hasNext.value"
        :title="t('shipment.overlay.next')"
        @click="navigator.goNext()"
      />
    </div>
    <v-btn
      v-else-if="mode === 'page'"
      size="small"
      variant="text"
      prepend-icon="mdi-chevron-left"
      data-testid="ficha-back"
      @click="$emit('back')"
    >
      {{ t("platform.records.back_to_list") }}
    </v-btn>

    <div class="fh-id">
      <div class="fh-num">#{{ shipment?.id ?? viewId ?? "—" }}</div>
      <button
        type="button"
        class="fh-sub"
        :title="
          subtitle
            ? t('shipment.header.edit_dates')
            : t('shipment.header.set_dates_title')
        "
        @click="ui.openModal('dates')"
      >
        {{ subtitle || t("shipment.header.set_dates") }}
      </button>
    </div>

    <button class="fh-client" type="button" @click="ui.openModal('cliente')">
      <v-icon icon="mdi-account-outline" size="18" />
      <SelfRegisteredBadge :mark="shipment?.self_registration" />
      <span class="fh-client-txt">
        <span class="fh-client-name" :title="clientName">{{ clientName }}</span>
        <span class="fh-client-sub">{{ clientSubtitle }}</span>
      </span>
    </button>

    <MiniStatusBar @click="ui.openModal('stato')" />

    <v-spacer />

    <ShipmentNextStep />
    <ShipmentCommunicationMenu :recipients="contactRecipients" />

    <button
      type="button"
      class="fh-icon"
      :title="t('shipment.layout.tracking_events')"
      @click="ui.openTracking()"
    >
      <v-icon icon="mdi-truck-fast" size="18" />
    </button>
    <button
      type="button"
      class="fh-icon"
      :title="t('shipment.layout.documents')"
      @click="ui.openDoc()"
    >
      <v-icon icon="mdi-file-document-multiple-outline" size="18" />
    </button>
    <button
      type="button"
      class="fh-icon"
      :title="t('shipment.layout.audit_trail')"
      @click="ui.openAudit()"
    >
      <v-icon icon="mdi-history" size="18" />
    </button>

    <template v-if="mode === 'modal'">
      <v-btn
        :href="fullPageHref"
        target="_blank"
        rel="noopener"
        variant="text"
        size="small"
        icon="mdi-open-in-new"
        :title="t('shipment.overlay.open_full_page')"
        data-testid="ficha-open-page"
      />
      <v-btn
        variant="text"
        size="small"
        icon="mdi-close"
        :title="t('shipment.overlay.close')"
        data-testid="ficha-close"
        @click="$emit('close')"
      />
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { storeToRefs } from "pinia";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";
import SelfRegisteredBadge from "@shared/listing/SelfRegisteredBadge.vue";
import type { ContactRecipient } from "@shared/detail/ContactMenu.vue";
import { useShipmentStore } from "@shipment/stores/shipment.store";
import { useUiStore } from "@shipment/stores/ui.store";
import type { useRecordNavigator } from "@shipment/composables/useRecordNavigator";
import MiniStatusBar from "@shipment/components/shell/MiniStatusBar.vue";
import ShipmentNextStep from "@shipment/components/shell/ShipmentNextStep.vue";
import ShipmentCommunicationMenu from "./ShipmentCommunicationMenu.vue";

const props = defineProps<{
  mode: "modal" | "page";
  /** Solo en el modal: la cohorte del listado para anterior / siguiente. */
  navigator?: ReturnType<typeof useRecordNavigator>;
  viewId?: number | null;
}>();
defineEmits<{ (e: "close"): void; (e: "back"): void }>();

const { t } = useI18n();
const router = useRouter();
const route = useRoute();
const ui = useUiStore();
const store = useShipmentStore();
const { shipment, pickup, destination } = storeToRefs(store);

const clientName = computed<string>(
  () =>
    (shipment.value?.cliente as string | undefined) ||
    `${t("shipment.client_header.client")} —`,
);
const clientSubtitle = computed<string>(() => {
  const s = shipment.value as {
    cod_cliente?: string;
    city_cliente?: string;
  } | null;
  const parts: string[] = [];
  if (s?.cod_cliente) parts.push(`cod. ${s.cod_cliente}`);
  if (s?.city_cliente) parts.push(s.city_cliente);
  const label = t("shipment.client_header.client");
  return parts.length ? `${label} · ${parts.join(" ")}` : label;
});
const subtitle = computed<string>(() => {
  const s = shipment.value as {
    data_sped0?: string;
    data_sped1?: string;
  } | null;
  const m = (s?.data_sped0 || s?.data_sped1 || "").match(
    /^(\d{4})-(\d{2})-(\d{2})/,
  );
  return m
    ? t("shipment.header.shipped_on", { date: `${m[3]}/${m[2]}/${m[1]}` })
    : "";
});

/** Destinatario y remitente, con el teléfono y el e-mail de su dirección. */
function recipientOf(
  key: string,
  label: string,
  a: Record<string, unknown> | null | undefined,
): ContactRecipient {
  return {
    key,
    label,
    subtitle: String(a?.name ?? a?.nome ?? ""),
    phone: String(a?.tel || a?.cell || ""),
    email: String(a?.email ?? a?.mail ?? ""),
  };
}
const contactRecipients = computed<ContactRecipient[]>(() => [
  recipientOf(
    "dest",
    t("platform.contact.recipient"),
    destination.value as Record<string, unknown> | null,
  ),
  recipientOf(
    "pick",
    t("platform.contact.sender"),
    pickup.value as Record<string, unknown> | null,
  ),
]);

/** Ficha en página en blanco, sin el `view` que mantiene abierto el modal. */
const fullPageHref = computed(() => {
  const id = props.viewId ?? shipment.value?.id;
  if (!id) return undefined;
  const q = { ...route.query };
  delete q.view;
  return router.resolve({
    name: "shipment-detail",
    params: { id: String(id) },
    query: q,
  }).href;
});
</script>

<style scoped>
.fh {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 12px;
  padding: 8px 14px;
  border-bottom: 1px solid rgba(var(--v-border-color), 0.12);
  background: rgb(var(--v-theme-surface));
}
.fh-nav {
  display: flex;
  align-items: center;
  gap: 2px;
}
.fh-pos {
  min-width: 56px;
  text-align: center;
  font-size: 12px;
  font-feature-settings: "tnum";
  color: rgb(var(--v-theme-on-surface-variant));
}
.fh-id {
  display: flex;
  flex-direction: column;
  line-height: 1.2;
}
.fh-num {
  font-size: 18px;
  font-weight: 600;
  font-feature-settings: "tnum";
}
.fh-sub {
  appearance: none;
  border: 0;
  background: transparent;
  padding: 0;
  font: inherit;
  font-size: 12px;
  text-align: left;
  color: rgb(var(--v-theme-on-surface-variant));
  cursor: pointer;
}
.fh-sub:hover {
  color: rgb(var(--v-theme-primary));
}
.fh-client {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  max-width: 260px;
  padding: 4px 10px;
  border: 1px solid rgba(var(--v-border-color), 0.16);
  border-radius: 8px;
  background: transparent;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.fh-client-txt {
  display: flex;
  flex-direction: column;
  min-width: 0;
  line-height: 1.2;
}
.fh-client-name {
  font-weight: 500;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.fh-client-sub {
  font-size: 11px;
  color: rgb(var(--v-theme-on-surface-variant));
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.fh-icon {
  width: 34px;
  height: 34px;
  display: grid;
  place-items: center;
  border: 1px solid rgba(var(--v-border-color), 0.16);
  border-radius: 8px;
  background: transparent;
  color: rgb(var(--v-theme-on-surface-variant));
  cursor: pointer;
}
.fh-icon:hover {
  color: rgb(var(--v-theme-primary));
}
</style>
