<template>
  <div class="fh" data-testid="cargo-ficha-header">
    <!-- Línea 1: identidad. -->
    <div class="fh-l1">
      <div v-if="mode === 'modal' && navigator" class="fh-nav">
        <v-btn
          icon="mdi-chevron-left"
          size="small"
          variant="text"
          :disabled="!navigator.hasPrev.value"
          :title="t('cargo.overlay.prev')"
          @click="navigator.goPrev()"
        />
        <span class="fh-pos">
          <template v-if="navigator.index.value >= 0"
            >{{ navigator.index.value + 1 }} /
            {{ navigator.total.value || navigator.cached.value }}</template
          >
        </span>
        <v-btn
          icon="mdi-chevron-right"
          size="small"
          variant="text"
          :disabled="!navigator.hasNext.value"
          :title="t('cargo.overlay.next')"
          @click="navigator.goNext()"
        />
      </div>
      <v-btn
        v-else-if="mode === 'page'"
        size="small"
        variant="text"
        prepend-icon="mdi-chevron-left"
        data-testid="cargo-ficha-back"
        @click="$emit('back')"
      >
        {{ t("platform.records.back_to_list") }}
      </v-btn>

      <div class="fh-num">
        <v-icon icon="mdi-airplane" size="18" class="me-1" />#{{
          cargo?.id ?? viewId ?? "—"
        }}
      </div>

      <button class="fh-client" type="button" @click="ui.openModal('cliente')">
        <SelfRegisteredBadge :mark="cargo?.self_registration" />
        <span class="fh-client-name" :title="clientName">{{ clientName }}</span>
        <span class="fh-client-sub">{{ clientSubtitle }}</span>
        <v-icon icon="mdi-pencil-outline" size="14" class="fh-client-edit" />
      </button>

      <v-spacer />
      <CargoOperationsMenu />
      <template v-if="mode === 'modal'">
        <v-btn
          :href="fullPageHref"
          target="_blank"
          rel="noopener"
          variant="text"
          size="small"
          icon="mdi-open-in-new"
          :title="t('cargo.overlay.open_full_page')"
          data-testid="cargo-ficha-open-page"
        />
        <v-btn
          variant="text"
          size="small"
          icon="mdi-close"
          :title="t('cargo.overlay.close')"
          data-testid="cargo-ficha-close"
          @click="$emit('close')"
        />
      </template>
    </div>

    <!-- Línea 2: contexto a la izquierda; comunicación, impresión y consulta a la derecha. -->
    <div class="fh-l2">
      <div class="fh-ctx">
        <button type="button" class="fh-sub" @click="ui.openModal('flights')">
          {{ subtitle || t("shipment.header.set_dates") }}
        </button>
        <span v-if="routeLabel" class="fh-route"
          ><v-icon icon="mdi-map-marker-path" size="14" />{{ routeLabel }}</span
        >
        <BookingStatusBadge />
        <RatePendingBadge />
        <CargoOwnerChip v-if="sameRecord" />
        <CargoMiniStatusBar @click="ui.openModal('stato')" />
      </div>
      <div class="fh-actions">
        <CargoPrintMenu />
        <CargoQuoteMenu />
        <CargoLegButtons />
        <button
          type="button"
          class="topbar-iconbtn"
          :title="chatButtonTitle"
          data-testid="cargo-ficha-chat"
          @click="ui.openChat()"
        >
          <v-icon icon="mdi-chat-outline" size="18" />
          <span v-if="chat.hasUnread" class="topbar-iconbtn-dot" />
        </button>
        <button
          type="button"
          class="topbar-iconbtn"
          :title="t('cargo.azioni.partner_visibility')"
          @click="ui.openModal('partners')"
        >
          <v-icon icon="mdi-account-multiple-outline" size="18" />
          <span v-if="hasSharedPartners" class="topbar-iconbtn-dot" />
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { storeToRefs } from "pinia";
import { useRoute, useRouter } from "vue-router";
import SelfRegisteredBadge from "@shared/listing/SelfRegisteredBadge.vue";
import { cleanAirport } from "@cargo/utils/airport";
import { cargoDateLabel } from "@cargo/composables/cargoDates";
import { useCargoStore } from "@cargo/stores/cargo.store";
import { useUiStore } from "@cargo/stores/ui.store";
import { useChatStore } from "@cargo/stores/chat.store";
import type { useRecordNavigator } from "@cargo/composables/useRecordNavigator";
import CargoOperationsMenu from "./CargoOperationsMenu.vue";
import CargoPrintMenu from "@cargo/components/cargo/CargoPrintMenu.vue";
import CargoQuoteMenu from "@cargo/components/cargo/CargoQuoteMenu.vue";
import CargoLegButtons from "@cargo/components/cargo/legs/CargoLegButtons.vue";
import CargoMiniStatusBar from "@cargo/components/shell/CargoMiniStatusBar.vue";
import CargoOwnerChip from "@cargo/components/cargo/owner/CargoOwnerChip.vue";
import BookingStatusBadge from "@cargo/components/cargo/booking/BookingStatusBadge.vue";
import RatePendingBadge from "@cargo/components/cargo/booking/RatePendingBadge.vue";

const props = defineProps<{
  mode: "modal" | "page";
  viewId: number | null;
  navigator?: ReturnType<typeof useRecordNavigator>;
}>();
defineEmits<{ (e: "close"): void; (e: "back"): void }>();

const { t, locale } = useI18n();
const ui = useUiStore();
const chat = useChatStore();
const route = useRoute();
const router = useRouter();
const {
  cargo,
  pickup,
  destination,
  clientName: clientNameRef,
} = storeToRefs(useCargoStore());

const sameRecord = computed<boolean>(
  () => props.viewId == null || Number(cargo.value?.id) === props.viewId,
);

const clientName = computed<string>(
  () =>
    clientNameRef.value ||
    (cargo.value?.cliente as string | undefined) ||
    `${t("cargo.header.client")} —`,
);
const clientSubtitle = computed<string>(() => {
  const parts: string[] = [];
  const paese = cargo.value?.paese_sed as string | undefined;
  if (paese) parts.push(paese);
  const rif = cargo.value?.RIF_cliente || cargo.value?.rif_cliente;
  if (rif) parts.push(t("cargo.header.ref", { ref: rif }));
  return [t("cargo.header.client"), ...parts].join(" · ");
});
const subtitle = computed<string>(() => {
  const date = cargo.value?.data_sped0 || cargo.value?.data_sped1;
  if (!date) return "";
  const label = cargoDateLabel(date, locale.value);
  return label ? t("cargo.header.date_of", { date: label }) : "";
});
/** Ruta aérea «MXP → MAD» con los aeropuertos del cargo, si vienen en el registro. */
const routeLabel = computed<string>(() => {
  const o =
    cleanAirport(cargo.value?.terminal_part) ||
    cleanAirport(pickup.value?.dhl_airport);
  const d =
    cleanAirport(cargo.value?.terminal_dest) ||
    cleanAirport(destination.value?.dhl_airport);
  return o || d ? `${o || "—"} → ${d || "—"}` : "";
});
const hasSharedPartners = computed<boolean>(() =>
  [cargo.value?.id_partner_show1, cargo.value?.id_partner_show2].some(
    (x) => x && String(x) !== "0",
  ),
);
const chatButtonTitle = computed<string>(() => {
  if (!chat.hasUnread) return t("cargo.header.chat");
  const total = chat.counter?.total ?? 0;
  return t("cargo.header.chat_new", { n: total }, total);
});
const fullPageHref = computed(() => {
  if (!props.viewId) return undefined;
  const query = { ...route.query };
  delete query.view;
  return router.resolve({
    name: "cargo-detail",
    params: { id: String(props.viewId) },
    query,
  }).href;
});
</script>

<style scoped>
.fh {
  background: rgb(var(--v-theme-surface));
  border-bottom: 1px solid rgba(var(--v-border-color), 0.12);
}
.fh-l1,
.fh-ctx {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px 10px;
  flex: 1 1 320px;
  min-width: 0;
}
/* Las acciones viajan juntas: si no caben, pasan a la línea siguiente enteras, nunca partidas. */
.fh-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 0 0 auto;
  margin-left: auto;
}
.fh-l2 {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px 10px;
  padding: 8px 14px;
}
.fh-l2 {
  padding-top: 0;
  padding-bottom: 10px;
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
.fh-num {
  display: inline-flex;
  align-items: center;
  font-size: 19px;
  font-weight: 600;
  font-feature-settings: "tnum";
}
.fh-client {
  display: inline-flex;
  align-items: baseline;
  gap: 8px;
  max-width: 560px;
  padding: 2px 8px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.fh-client:hover {
  background: rgba(var(--v-theme-primary), 0.08);
}
.fh-client-name {
  font-size: 17px;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.fh-client-sub {
  font-size: 12px;
  color: rgb(var(--v-theme-on-surface-variant));
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.fh-client-edit {
  opacity: 0;
  align-self: center;
}
.fh-client:hover .fh-client-edit {
  opacity: 0.7;
}
.fh-sub {
  appearance: none;
  border: 0;
  background: transparent;
  padding: 0;
  font: inherit;
  font-size: 12.5px;
  color: rgb(var(--v-theme-on-surface-variant));
  cursor: pointer;
}
.fh-sub:hover {
  color: rgb(var(--v-theme-primary));
}
.fh-route {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12.5px;
  color: rgb(var(--v-theme-on-surface-variant));
}
</style>
