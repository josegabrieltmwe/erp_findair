<template>
  <!--
    Ficha de la expedición como PÁGINA EN BLANCO (enlace directo): sin menú lateral ni marco de navegación. El
    contenido es el mismo que el del modal del listado (ShipmentFicha). «Volver al listado» regresa a donde se estaba.
  -->
  <div class="fpage">
    <ShipmentFicha
      mode="page"
      :navigator="navigator"
      :view-id="routeId"
      @back="goBack"
      @retry="load"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useTheme } from "vuetify";
import { applyThemeMode } from "@shared/platform/themeMode";
import { useShipmentStore } from "@shipment/stores/shipment.store";
import { useToastStore } from "@shipment/stores/toast.store";
import { useUiStore, type ModalName } from "@shipment/stores/ui.store";
import ShipmentFicha from "@shipment/components/shipment/ficha/ShipmentFicha.vue";

import { useRecordNavigator } from "@shipment/composables/useRecordNavigator";
import { useRecordShortcuts } from "@shared/detail/useRecordShortcuts";

const route = useRoute();
const router = useRouter();
const theme = useTheme();
const store = useShipmentStore();
const toasts = useToastStore();
const ui = useUiStore();

const routeId = computed<number | null>(() => {
  const id = Number(route.params.id);
  return Number.isFinite(id) && id > 0 ? id : null;
});

// Paginador del grupo filtrado (el mismo del modal) y sus atajos de teclado.
const navigator = useRecordNavigator(
  computed<number | null>(() => routeId.value),
);
useRecordShortcuts(navigator, () => goBackToList());

async function load(): Promise<void> {
  if (routeId.value === null) {
    toasts.push("error", "Invalid shipment id");
    return;
  }
  await store.load(routeId.value);

  const m = route.query.modal;
  if (typeof m === "string" && m !== "") {
    ui.openModal(m as Exclude<ModalName, null>);
  }
}

/** Esc: al listado con los filtros del grupo, aunque se haya llegado saltando entre registros. */
function goBackToList(): void {
  void router.push({
    name: "shipment-list",
    query: { ...route.query, restore: "1" },
  });
}

/** Vuelve a donde se estaba (listado filtrado incluido); sin historial, al listado. */
function goBack(): void {
  if (window.history.length > 1) router.back();
  else
    void router.push({
      name: "shipment-list",
      query: { ...route.query, restore: "1" },
    });
}

onMounted(() => {
  void navigator.ensureLoaded(route.query, routeId.value);
  // Paleta de la ficha con el modo que eligió el usuario: entrar en la ficha no cambia claro/oscuro.
  applyThemeMode(theme, "shipmentV2");
  void load();
});
// Al salir se vuelve a la paleta base con el mismo modo.
onBeforeUnmount(() => applyThemeMode(theme, "base"));
watch(() => route.params.id, load);
</script>

<style scoped>
.fpage {
  min-height: 100vh;
  height: 100vh;
  display: flex;
  flex-direction: column;
  background: rgb(var(--v-theme-background));
}
</style>
