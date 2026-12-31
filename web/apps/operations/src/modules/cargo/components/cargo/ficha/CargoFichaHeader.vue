<template>
  <div
    class="fh"
    :class="{ 'fh--panel': mode === 'panel' }"
    data-testid="cargo-ficha-header"
  >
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

      <FichaRouteStrip
        :from="routeFrom"
        :to="routeTo"
        :progress="routeProgress"
      />

      <v-spacer />
      <CargoOperationsMenu />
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

    <!-- Línea 2: contexto a la izquierda; comunicación, impresión y consulta a la derecha. -->
    <div class="fh-l2">
      <div class="fh-ctx">
        <button type="button" class="fh-sub" @click="ui.openModal('flights')">
          {{ subtitle || t("shipment.header.set_dates") }}
        </button>
        <BookingStatusBadge />
        <RatePendingBadge />
        <CargoOwnerChip v-if="sameRecord" />
        <CargoMiniStatusBar @click="ui.openModal('stato')" />
      </div>
      <div class="fh-actions">
        <CargoQuoteMenu />
        <CargoPrintMenu />
        <CargoLegButtons />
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
import FichaRouteStrip from "@shared/detail/FichaRouteStrip.vue";
import { cleanAirport } from "@cargo/utils/airport";
import { countryFlagEmoji, iataFlagEmoji } from "@cargo/utils/country";
import { useCargoLifecycle } from "@cargo/composables/useCargoLifecycle";
import { cargoDateLabel } from "@cargo/composables/cargoDates";
import { useCargoStore } from "@cargo/stores/cargo.store";
import { useUiStore } from "@cargo/stores/ui.store";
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
/* Panel lateral (~480 px): las dos líneas se parten en filas en vez de desbordar. */
.fh--panel .fh-l1,
.fh--panel .fh-l2,
.fh--panel .fh-ctx,
.fh--panel .fh-actions {
  flex-wrap: wrap;
}
.fh--panel .fh-client {
  flex: 1 1 140px;
  min-width: 0;
}
</style>
