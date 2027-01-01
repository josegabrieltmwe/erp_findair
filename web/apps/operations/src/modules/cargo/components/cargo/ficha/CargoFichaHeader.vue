<template>
  <div
    class="fh"
    :class="{ 'fh--panel': mode === 'panel' }"
    data-testid="cargo-ficha-header"
  >
    <!-- Línea 1: identidad. -->
    <div class="fh-l1">
      <v-btn
        v-if="mode === 'page'"
        size="small"
        variant="text"
        prepend-icon="mdi-chevron-left"
        data-testid="cargo-ficha-back"
        @click="$emit('back')"
      >
        {{ t("platform.records.back_to_list") }}
      </v-btn>
      <div v-if="mode !== 'panel' && navigator" class="fh-nav">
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

      <FichaRouteStrip
        :from="routeFrom"
        :to="routeTo"
        :progress="routeProgress"
      />

      <span
        v-if="panels.openRole && openLegId"
        class="fh-legchip"
        data-testid="cargo-leg-chip"
        >{{ t(`platform.ops.cargo_step.tab_${panels.openRole}`) }} · #{{
          openLegId
        }}<template v-if="legDate"> · {{ legDate }}</template></span
      >
      <button
        v-else
        type="button"
        class="fh-sub"
        @click="ui.openModal('flights')"
      >
        {{ subtitle || t("shipment.header.set_dates") }}
      </button>

      <v-spacer />
      <div class="fh-end">
        <img
          v-if="cargo?.partner_mark?.logo"
          class="fh-logo"
          :src="cargo.partner_mark.logo"
          :alt="cargo.partner_mark.name"
          :title="cargo.partner_mark.name"
          data-testid="ficha-partner-logo"
        />
        <span
          v-else-if="cargo?.partner_mark?.name"
          class="fh-chip"
          data-testid="ficha-partner-name"
          >{{ cargo.partner_mark.name }}</span
        >

        <ShipmentOperationsMenu v-if="panels.openRole" />
        <CargoOperationsMenu v-else />
        <template v-if="mode !== 'page'">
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
    </div>

    <!-- Línea 2: pestañas de tramos (con su estado) a la izquierda; estado, siguiente paso, comunicación e impresión a la derecha. -->
    <div class="fh-l2">
      <div class="fh-tabs" role="tablist" data-testid="cargo-leg-tabs">
        <button
          v-for="tab in legTabs"
          :key="tab.role ?? 'cargo'"
          type="button"
          role="tab"
          class="fh-tab"
          :class="{
            'fh-tab--on': panels.openRole === tab.role,
            'fh-tab--add': tab.add,
          }"
          :aria-selected="panels.openRole === tab.role"
          :disabled="tab.disabled"
          :title="tab.title"
          :data-testid="`cargo-tab-${tab.role ?? 'cargo'}`"
          @click="onTab(tab)"
        >
          <v-icon
            v-if="tab.add"
            :icon="tab.busy ? 'mdi-loading mdi-spin' : 'mdi-plus'"
            size="14"
          />
          <span v-else class="fh-dot fh-dot--ok" />
          {{ tab.label }}
        </button>
      </div>
      <TerminalAddressDialog
        v-model="pickupLeg.terminalPrompt.show.value"
        :info="pickupLeg.terminalPrompt.info.value"
        @resolved="pickupLeg.terminalPrompt.onResolved"
        @skip="pickupLeg.terminalPrompt.onSkip"
      />
      <TerminalAddressDialog
        v-model="deliveryLeg.terminalPrompt.show.value"
        :info="deliveryLeg.terminalPrompt.info.value"
        @resolved="deliveryLeg.terminalPrompt.onResolved"
        @skip="deliveryLeg.terminalPrompt.onSkip"
      />
      <ShipmentLegBar
        v-if="panels.openRole"
        :view-id="openLegId"
        class="fh-legbar"
        data-testid="cargo-leg-bar"
      />
      <div v-if="!panels.openRole" class="fh-badges">
        <BookingStatusBadge />
        <RatePendingBadge />
        <CargoOwnerChip v-if="sameRecord" />
      </div>
      <div v-if="!panels.openRole" class="fh-actions">
        <CargoStatusMenu />
        <CargoNextStep />
        <CargoQuoteMenu />
        <CargoPrintMenu />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent, provide } from "vue";
import { useI18n } from "vue-i18n";
import { storeToRefs } from "pinia";
import { useRoute, useRouter } from "vue-router";
import SelfRegisteredBadge from "@shared/listing/SelfRegisteredBadge.vue";
import FichaRouteStrip from "@shared/detail/FichaRouteStrip.vue";
import { cleanAirport } from "@cargo/utils/airport";
import { countryFlagEmoji, iataFlagEmoji } from "@cargo/utils/country";
import { useCargoLifecycle } from "@cargo/composables/useCargoLifecycle";
import { cargoDateLabel } from "@cargo/composables/cargoDates";
import { useCargoStore } from "@cargo/stores/cargo.store";
import { useShipmentStore } from "@shipment/stores/shipment.store";
import { HOST_CARGO_ID } from "@shipment/components/shipment/relations/cargoParent";
import { useUiStore } from "@cargo/stores/ui.store";
import type { useRecordNavigator } from "@cargo/composables/useRecordNavigator";
import TerminalAddressDialog from "@cargo/components/cargo/TerminalAddressDialog.vue";
import { useCargoLegCreate } from "@cargo/composables/useCargoLegCreate";
import CargoOperationsMenu from "./CargoOperationsMenu.vue";

// Con un tramo abierto la cabecera muestra las acciones de ESA expedición (estado, siguiente paso, comunicación,
// operaciones): no entran en el bundle de la ficha hasta que se abre un tramo.
const ShipmentLegBar = defineAsyncComponent(
  () => import("@shipment/components/shipment/ficha/ShipmentLegBar.vue"),
);
const ShipmentOperationsMenu = defineAsyncComponent(
  () =>
    import("@shipment/components/shipment/ficha/ShipmentOperationsMenu.vue"),
);
import CargoPrintMenu from "@cargo/components/cargo/CargoPrintMenu.vue";
import CargoQuoteMenu from "@cargo/components/cargo/CargoQuoteMenu.vue";
import CargoStatusMenu from "./CargoStatusMenu.vue";
import CargoNextStep from "./CargoNextStep.vue";
import {
  useLegPanelsStore,
  type CargoLegRole,
} from "@cargo/stores/leg_panels.store";
import { legShipmentId } from "@cargo/composables/cargoLegs";
import CargoOwnerChip from "@cargo/components/cargo/owner/CargoOwnerChip.vue";
import BookingStatusBadge from "@cargo/components/cargo/booking/BookingStatusBadge.vue";
import RatePendingBadge from "@cargo/components/cargo/booking/RatePendingBadge.vue";

const props = defineProps<{
  mode: "modal" | "page" | "panel";
  viewId: number | null;
  navigator?: ReturnType<typeof useRecordNavigator>;
}>();
defineEmits<{ (e: "close"): void; (e: "back"): void }>();

const { t, locale } = useI18n();
const ui = useUiStore();
const route = useRoute();
const router = useRouter();
const {
  cargo,
  pickup,
  destination,
  clientName: clientNameRef,
} = storeToRefs(useCargoStore());

const shipmentStore = useShipmentStore();
// La barra del tramo vive en esta cabecera: no necesita el chip que enlaza con el cargo que ya se está viendo.
provide(
  HOST_CARGO_ID,
  computed(() => Number(cargo.value?.id) || 0),
);
const panels = useLegPanelsStore();
/** Fecha de envío del tramo abierto (dd/mm/aaaa), cuando ya cargó. */
const legDate = computed<string>(() => {
  const s = shipmentStore.shipment as {
    id?: number | string;
    data_sped0?: string;
    data_sped1?: string;
  } | null;
  if (!s || Number(s.id) !== openLegId.value) return "";
  const m = (s.data_sped0 || s.data_sped1 || "").match(
    /^(\d{4})-(\d{2})-(\d{2})/,
  );
  return m ? `${m[3]}/${m[2]}/${m[1]}` : "";
});
/** Id de la expedición del tramo abierto (recogida o entrega), o null en la pestaña Cargo. */
const openLegId = computed<number | null>(() =>
  panels.openRole ? legShipmentId(cargo.value, panels.openRole) : null,
);
interface LegTab {
  role: CargoLegRole | null;
  label: string;
  /** Tramo sin expedición: la pestaña es un botón «+ Recogida» que la crea. */
  add: boolean;
  busy: boolean;
  disabled: boolean;
  title: string;
}
const pickupLeg = useCargoLegCreate("pickup");
const deliveryLeg = useCargoLegCreate("delivery");
/** Recogida · Cargo · Entrega. Un tramo sin expedición se ofrece como «+ Recogida» / «+ Entrega» para crearlo. */
const legTabs = computed<LegTab[]>(() => {
  const leg = (
    role: CargoLegRole,
    creator: ReturnType<typeof useCargoLegCreate>,
  ): LegTab => {
    const exists = !!legShipmentId(cargo.value, role);
    const blocked = creator.airportMissingKey.value;
    return {
      role,
      label: t(`platform.ops.cargo_step.tab_${role}`),
      add: !exists,
      busy: creator.creating.value,
      disabled: !exists && (creator.creating.value || !!blocked),
      title: exists
        ? t(`cargo.legs.show_${role}`)
        : blocked
          ? (t(blocked) as string)
          : (t(creator.createLabelKey.value) as string),
    };
  };
  return [
    leg("pickup", pickupLeg),
    {
      role: null,
      label: t("platform.ops.cargo_step.tab_cargo"),
      add: false,
      busy: false,
      disabled: false,
      title: "",
    },
    leg("delivery", deliveryLeg),
  ];
});

/** Abre el tramo; si no existe, lo crea (tras confirmar) y lo abre. */
async function onTab(tab: LegTab): Promise<void> {
  if (!tab.role) {
    panels.close();
    return;
  }
  if (!tab.add) {
    panels.open(tab.role);
    return;
  }
  const id = await (tab.role === "pickup" ? pickupLeg : deliveryLeg).create();
  if (id > 0) panels.open(tab.role);
}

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
  return parts.join(" · ");
});
const subtitle = computed<string>(() => {
  const date = cargo.value?.data_sped0 || cargo.value?.data_sped1;
  if (!date) return "";
  const label = cargoDateLabel(date, locale.value);
  return label ? t("cargo.header.date_of", { date: label }) : "";
});
/** Ruta aérea «MXP → MAD» con los aeropuertos del cargo, si vienen en el registro. */
/** Extremo de la ruta: «🇮🇹 MXP» (aeropuerto, con la bandera del aeropuerto o, si no, la de la dirección). */
function routeEnd(code: string, iso: string | null | undefined): string {
  if (!code) return "";
  const flag = iataFlagEmoji(code) || countryFlagEmoji(iso);
  return flag ? `${flag} ${code}` : code;
}
const routeFrom = computed<string>(() =>
  routeEnd(
    cleanAirport(cargo.value?.terminal_part) ||
      cleanAirport(pickup.value?.dhl_airport),
    pickup.value?.id_paese_iso,
  ),
);
const routeTo = computed<string>(() =>
  routeEnd(
    cleanAirport(cargo.value?.terminal_dest) ||
      cleanAirport(destination.value?.dhl_airport),
    destination.value?.id_paese_iso,
  ),
);
/** Avance del ciclo de vida: pasos hechos sobre los que hay. */
const { segments } = useCargoLifecycle();
const routeProgress = computed<number>(() => {
  const n = segments.value.length;
  if (n < 2) return 0;
  return segments.value.filter((x) => x === "done").length / (n - 1);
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
  padding-bottom: 0;
  justify-content: space-between;
}
/* Fila 1 nunca se parte: a la derecha el grupo logo + menús; el cliente cede y se corta con «…». */
.fh-l1 {
  flex-wrap: nowrap;
  flex: 0 0 auto;
  padding: 8px 14px 0;
}
.fh-end {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: 0 0 auto;
}
.fh-badges {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: 1 1 auto;
  min-width: 0;
  flex-wrap: wrap;
}
.fh-nav {
  flex: 0 0 auto;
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
  min-width: 0;
  flex: 0 1 auto;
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
  flex: 0 0 auto;
  white-space: nowrap;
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
/* Panel lateral (~480 px): las dos líneas se parten en filas en vez de desbordar. */
.fh--panel .fh-l1 {
  flex-wrap: wrap;
}
.fh--panel .fh-l2,
.fh--panel .fh-ctx,
.fh--panel .fh-actions {
  flex-wrap: wrap;
}
.fh--panel .fh-client {
  flex: 1 1 140px;
  min-width: 0;
}
.fh-tabs {
  display: flex;
  gap: 2px;
  flex: 0 1 auto;
}
.fh-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: rgba(var(--v-theme-on-surface), 0.25);
}
.fh-dot--ok {
  background: rgb(var(--v-theme-success));
}
.fh-dot--missing {
  background: rgb(var(--v-theme-warning));
}
.fh-tab {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 14px;
  font: inherit;
  font-size: 13px;
  color: rgb(var(--v-theme-on-surface-variant));
  background: transparent;
  border: 0;
  border-bottom: 2px solid transparent;
  cursor: pointer;
}
.fh-tab:hover:not(:disabled) {
  color: rgb(var(--v-theme-on-surface));
}
.fh-tab:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
/* Tramo sin crear: pestaña discontinua «+ Recogida» que lo crea. */
.fh-tab--add {
  border: 1px dashed rgba(var(--v-theme-on-surface), 0.3);
  border-radius: 8px;
  margin: 3px 2px;
  padding: 3px 10px;
  color: rgb(var(--v-theme-primary));
}
.fh-tab--add:hover:not(:disabled) {
  background: rgba(var(--v-theme-primary), 0.08);
}
.fh-legchip {
  flex: 0 0 auto;
  padding: 1px 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
  background: rgba(var(--v-theme-primary), 0.12);
  color: rgb(var(--v-theme-primary));
  white-space: nowrap;
}
.fh-legbar {
  flex: 1 1 auto;
  min-width: 0;
  justify-content: flex-end;
}
/* En esta fila las acciones del tramo comparten ancho con las pestañas: el contexto cede en vez de forzar una línea. */
.fh-legbar :deep(.fh-ctx) {
  flex: 0 1 auto;
}
.fh-tab--on {
  color: rgb(var(--v-theme-primary));
  border-bottom-color: rgb(var(--v-theme-primary));
  font-weight: 600;
}
.fh-logo {
  height: 22px;
  max-width: 96px;
  object-fit: contain;
}
.fh-chip {
  display: inline-flex;
  align-items: center;
  padding: 1px 9px;
  border-radius: 12px;
  font-size: 12px;
  background: rgba(var(--v-theme-on-surface), 0.06);
}
</style>
