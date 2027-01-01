<template>
  <!--
    Ficha de una expedición: UNA sola pantalla que se muestra de dos maneras (modal sobre el listado o página en
    blanco). Lleva dentro todo lo que antes vivía repartido entre el cajón del listado y la página completa:
    cabecera con acciones, contexto, tarjetas, cajones de documentos / chat / auditoría / tracking, sub-modales,
    chat en tiempo real y recálculo de precios.
  -->
  <div class="shipment-v2 ficha" :data-theme="ui.v2Theme" :data-mode="mode">
    <ShipmentFichaHeader
      v-if="!headless"
      :mode="mode"
      :navigator="navigator"
      :view-id="viewId"
      @close="$emit('close')"
      @back="$emit('back')"
    />

    <div class="ficha-body">
      <DetailLoadState
        v-if="store.error && !store.shipment"
        :loading="false"
        :heading="`#${viewId ?? ''}`"
        :title="errorTitle"
        :message="errorMessage"
        :detail="permanent ? '' : String(store.error ?? '')"
        :permanent="permanent"
        :retry-label="t('common.retry')"
        :back-label="t('platform.records.back_to_list')"
        :back-to="{ name: 'shipment-list' }"
        @retry="$emit('retry')"
      />
      <v-skeleton-loader
        v-else-if="!store.shipment || !sameRecord"
        type="card-avatar, list-item-three-line, table-tbody"
        class="ma-3"
      />
      <ShipmentOverviewV2 v-else />
    </div>

    <template v-if="store.shipment && sameRecord">
      <DocumentsDrawer />
      <ChatDrawer ref="chatDrawerRef" />
      <ShipmentAuditDrawer />
      <ShipmentTrackingDrawer />
      <ShipmentModals />
      <ShipmentLdvDialog v-model="ldvOpen" :shipment-id="store.id" />
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import {
  useCopilotDialog,
  useCopilotRefresh,
} from "@shared/platform/copilotDock";
import DetailLoadState from "@shared/detail/DetailLoadState.vue";
import {
  classifyDetailLoadError,
  isPermanentDetailLoadError,
} from "@shared/detail/detailLoadError";
import { useShipmentStore } from "@shipment/stores/shipment.store";
import { useUiStore } from "@shipment/stores/ui.store";
import type { useRecordNavigator } from "@shipment/composables/useRecordNavigator";
import { useChatRealtime } from "@shipment/composables/useChatRealtime";
import { usePricingRecalc } from "@shipment/composables/usePricingRecalc";
import ShipmentFichaHeader from "./ShipmentFichaHeader.vue";
import ShipmentOverviewV2 from "@shipment/components/shipment/overview/ShipmentOverviewV2.vue";
import DocumentsDrawer from "@shipment/components/shipment/drawers/DocumentsDrawer.vue";
import ChatDrawer from "@shipment/components/shipment/drawers/ChatDrawer.vue";
import ShipmentAuditDrawer from "@shipment/components/shipment/audit/ShipmentAuditDrawer.vue";
import ShipmentTrackingDrawer from "@shipment/components/shipment/tracking/ShipmentTrackingDrawer.vue";
import ShipmentModals from "@shipment/components/shipment/modals/ShipmentModals.vue";
import ShipmentLdvDialog from "@shipment/components/shipment/ShipmentLdvDialog.vue";

const props = defineProps<{
  /** modal: sobre el listado · page: página en blanco · panel: columna lateral (cockpit), sin paginador propio. */
  mode: "modal" | "page" | "panel";
  /** Id que se quiere ver: mientras el store aún tiene el registro anterior no se pinta su contenido. */
  viewId: number | null;
  navigator?: ReturnType<typeof useRecordNavigator>;
  /** Sin cabecera propia: la pinta quien la aloja (la ficha del cargo con un tramo abierto). */
  headless?: boolean;
}>();
const emit = defineEmits<{
  (e: "close"): void;
  (e: "back"): void;
  (e: "retry"): void;
  /** El registro se recargó tras un cambio (guardado, estado…): quien tenga una cola o un listado debe releerlo. */
  (e: "changed"): void;
}>();

watch(
  () => store.shipment,
  (next, prev) => {
    if (next && prev && Number(next.id) === Number(prev.id)) emit("changed");
  },
);

const { t } = useI18n();
const store = useShipmentStore();
const ui = useUiStore();

const sameRecord = computed<boolean>(
  () => props.viewId == null || Number(store.shipment?.id) === props.viewId,
);

/** Chat en tiempo real: un solo EventSource mientras la ficha está montada. */
const chatDrawerRef = ref<{ appendLiveMessage: () => Promise<void> } | null>(
  null,
);
useChatRealtime({
  currentShipmentId: computed<number | null>(() => store.id),
  onMessage: () => {
    void chatDrawerRef.value?.appendLiveMessage();
  },
});
/** Recálculo de precios al cambiar peso, bultos, servicio o ruta (respeta los candados). */
usePricingRecalc();

// El copiloto refresca la ficha tras una acción confirmada y puede pedir uno de sus diálogos.
const ldvOpen = ref(false);
useCopilotRefresh(async () => {
  if (store.id) await store.load(store.id);
});
useCopilotDialog(
  () => store.id,
  (request) => {
    if (request.dialog === "shipment_chat") {
      ui.chatDraft = request.draft ?? "";
      ui.openChat();
    } else if (request.dialog === "shipment_ldv") {
      ldvOpen.value = true;
    } else {
      ui.openModal("proforma");
    }
  },
);

/** Texto del fallo de carga, por código y no por el mensaje del API (que llega en italiano). */
const kind = computed(() => classifyDetailLoadError(store.errorCode));
const permanent = computed(() => isPermanentDetailLoadError(kind.value));
const errorTitle = computed(() =>
  kind.value === "access_denied"
    ? t("shipment.detail.access_denied")
    : kind.value === "not_found"
      ? t("shipment.detail.not_found")
      : t("shipment.detail.load_error"),
);
const errorMessage = computed(() =>
  kind.value === "access_denied"
    ? t("shipment.detail.access_denied_text", { id: props.viewId })
    : kind.value === "not_found"
      ? t("shipment.detail.not_found_text", { id: props.viewId })
      : t("shipment.detail.load_error_text"),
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
/* Marco de la ficha en ventana. Sin scoped: el contenido del v-dialog se teleporta fuera del componente, y se
   usa desde el listado courier, el cargo y los paneles de tramos. */
.sdo-theme {
  height: 94vh;
  display: flex;
  flex-direction: column;
}
/* Vuetify da el foco al contenedor del diálogo (tabindex -1) para atrapar el teclado; es un contenedor, no un
   control, y la regla global de :focus-visible le pintaba un contorno azul alrededor de toda la ficha. */
.sdo-dialog:focus,
.sdo-dialog:focus-visible,
.cdo-dialog:focus,
.cdo-dialog:focus-visible {
  outline: none;
}
.sdo-dialog {
  max-height: 94vh;
  border-radius: 12px;
  overflow: hidden;
}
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
