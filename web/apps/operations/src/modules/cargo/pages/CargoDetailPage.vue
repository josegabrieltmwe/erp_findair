<template>
  <!--
    Ficha del cargo como PÁGINA EN BLANCO (enlace directo): sin menú lateral. Mismo contenido que el modal del listado
    (CargoFicha). «Volver al listado» regresa a donde se estaba.
  -->
  <div class="fpage">
    <CargoFicha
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
import { useCargoStore } from "@cargo/stores/cargo.store";
import CargoFicha from "@cargo/components/cargo/ficha/CargoFicha.vue";

import { useRecordNavigator } from "@cargo/composables/useRecordNavigator";
import { useRecordShortcuts } from "@shared/detail/useRecordShortcuts";

const route = useRoute();
const router = useRouter();
const theme = useTheme();
const store = useCargoStore();

const routeId = computed<number | null>(() => {
  const id = Number(route.params.id ?? window.__TMWE_CARGO__?.cargoId ?? 0);
  return Number.isFinite(id) && id > 0 ? id : null;
});

// Paginador del grupo filtrado (el mismo del modal) y sus atajos de teclado.
const navigator = useRecordNavigator(
  computed<number | null>(() => routeId.value),
);
useRecordShortcuts(navigator, () => goBackToList());

async function load(): Promise<void> {
  if (routeId.value === null) return;
  store.error = null;
  await store.load(routeId.value);
}

/** Esc: al listado con los filtros del grupo, aunque se haya llegado saltando entre registros. */
function goBackToList(): void {
  void router.push({
    name: "cargo-list",
    query: { ...route.query, restore: "1" },
  });
}

/** Vuelve a donde se estaba (listado filtrado incluido); sin historial, al listado. */
function goBack(): void {
  if (window.history.length > 1) router.back();
  else
    void router.push({
      name: "cargo-list",
      query: { ...route.query, restore: "1" },
    });
}

onMounted(() => {
  void navigator.ensureLoaded(route.query, routeId.value);
  // Paleta de la ficha con el modo que eligió el usuario: entrar en la ficha no cambia claro/oscuro.
  applyThemeMode(theme, "shipmentV2");
  void load();
});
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
