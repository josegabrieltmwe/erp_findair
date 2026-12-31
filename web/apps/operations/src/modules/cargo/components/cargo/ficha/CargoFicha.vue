<template>
  <!--
    Ficha de un cargo: UNA sola pantalla que se muestra como modal sobre el listado o como página en blanco.
    Lleva dentro la cabecera de dos líneas, el cuerpo, el chat, los paneles de tramos y los sub-modales.
  -->
  <div class="shipment-v2 ficha" :data-theme="ui.v2Theme" :data-mode="mode">
    <CargoFichaHeader
      :mode="mode"
      :navigator="navigator"
      :view-id="viewId"
      @close="$emit('close')"
      @back="$emit('back')"
    />

    <div class="ficha-body">
      <DetailLoadState
        v-if="store.error && !store.cargo"
        :loading="false"
        :heading="`#${viewId ?? ''}`"
        :title="errorTitle"
        :message="errorMessage"
        :detail="permanent ? '' : String(store.error ?? '')"
        :permanent="permanent"
        :retry-label="t('common.retry')"
        :back-label="t('platform.records.back_to_list')"
        :back-to="{ name: 'cargo-list' }"
        @retry="$emit('retry')"
      />
      <v-skeleton-loader
        v-else-if="!store.cargo || !sameRecord"
        type="card-avatar, list-item-three-line, table-tbody"
        class="ma-3"
      />
      <template v-else>
        <CargoRouteChangeNotice />
        <CargoOverviewV2 v-show="!legPanels.openRole" />
        <CargoLegPanels />
      </template>
    </div>

    <template v-if="store.cargo && sameRecord">
      <CargoChatDrawer ref="chatDrawerRef" />
      <CargoModals />
      <PdfLoadingOverlay />
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useCopilotRefresh } from "@shared/platform/copilotDock";
import DetailLoadState from "@shared/detail/DetailLoadState.vue";
import {
  classifyDetailLoadError,
  isPermanentDetailLoadError,
} from "@shared/detail/detailLoadError";
import { useCargoStore } from "@cargo/stores/cargo.store";
import { useUiStore } from "@cargo/stores/ui.store";
import type { useRecordNavigator } from "@cargo/composables/useRecordNavigator";
import { useChatRealtime } from "@cargo/composables/useChatRealtime";
import { usePricingRecalc } from "@cargo/composables/usePricingRecalc";
import { useLegPanelsStore } from "@cargo/stores/leg_panels.store";
import CargoFichaHeader from "./CargoFichaHeader.vue";
import CargoOverviewV2 from "@cargo/components/cargo/overview/CargoOverviewV2.vue";
import CargoRouteChangeNotice from "@cargo/components/cargo/CargoRouteChangeNotice.vue";
import CargoChatDrawer from "@cargo/components/cargo/drawers/CargoChatDrawer.vue";
import CargoLegPanels from "@cargo/components/cargo/legs/CargoLegPanels.vue";
import CargoModals from "@cargo/components/cargo/modals/CargoModals.vue";
import PdfLoadingOverlay from "@cargo/components/cargo/PdfLoadingOverlay.vue";

const props = defineProps<{
  /** modal: sobre el listado · page: página en blanco · panel: columna lateral (cockpit), sin paginador propio. */
  mode: "modal" | "page" | "panel";
  viewId: number | null;
  navigator?: ReturnType<typeof useRecordNavigator>;
}>();
const emit = defineEmits<{
  (e: "close"): void;
  (e: "back"): void;
  (e: "retry"): void;
  /** El registro se recargó tras un cambio (guardado, estado…): quien tenga una cola o un listado debe releerlo. */
  (e: "changed"): void;
}>();

watch(
  () => store.cargo,
  (next, prev) => {
    if (next && prev && Number(next.id) === Number(prev.id)) emit("changed");
  },
);

const { t } = useI18n();
const store = useCargoStore();
const legPanels = useLegPanelsStore();
const ui = useUiStore();

const sameRecord = computed<boolean>(
  () => props.viewId == null || Number(store.cargo?.id) === props.viewId,
);

/** Chat en tiempo real: un solo EventSource mientras la ficha está montada. */
const chatDrawerRef = ref<{ appendLiveMessage: () => Promise<void> } | null>(
  null,
);
useChatRealtime({
  currentShipmentId: computed<number | null>(() => {
    const n = Number(store.id);
    return store.id && Number.isFinite(n) ? n : null;
  }),
  onMessage: () => {
    void chatDrawerRef.value?.appendLiveMessage();
  },
});
/** Recálculo de precios al cambiar peso, vuelo o moneda (respeta los candados). */
usePricingRecalc();
useCopilotRefresh(async () => {
  if (store.id) await store.load(Number(store.id));
});

const kind = computed(() => classifyDetailLoadError(store.errorCode));
const permanent = computed(() => isPermanentDetailLoadError(kind.value));
const errorTitle = computed(() =>
  kind.value === "access_denied"
    ? t("cargo.page.access_denied")
    : kind.value === "not_found"
      ? t("cargo.page.not_found")
      : t("cargo.page.load_error"),
);
const errorMessage = computed(() =>
  kind.value === "access_denied"
    ? t("cargo.page.access_denied_text", { id: props.viewId })
    : kind.value === "not_found"
      ? t("cargo.page.not_found_text", { id: props.viewId })
      : t("cargo.page.load_error_text"),
);
</script>

<style scoped>
.ficha {
  display: flex;
  flex-direction: column;
  min-height: 0;
  height: 100%;
  background: rgb(var(--v-theme-background));
  color: rgb(var(--v-theme-on-background));
}
.ficha-body {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  padding: 10px 14px 16px;
}
</style>

<style>
/* Panel lateral (~480 px): las bandas de las tarjetas pasan a otra fila en vez de sobresalir. */
.ficha[data-mode="panel"] .cardh {
  flex-wrap: wrap;
  min-width: 0;
}
.ficha[data-mode="panel"] .cardh-edit {
  flex: 0 0 auto;
  max-width: 100%;
}
</style>
