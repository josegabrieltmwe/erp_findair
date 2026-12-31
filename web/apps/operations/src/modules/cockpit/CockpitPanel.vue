<template>
  <!-- La ficha al lado de la cola. Es la misma de envíos y cargo (mode="panel"); aquí solo se carga y se cierra. -->
  <aside class="cockpit-panel" data-testid="cockpit-panel">
    <v-theme-provider :theme="ui.v2VuetifyThemeName" class="cockpit-panel__theme">
      <component :is="ficha" mode="panel" :view-id="id" @close="emit('close')" @retry="load" @changed="emit('changed')" />
    </v-theme-provider>
  </aside>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, watch } from "vue";
import ShipmentFicha from "@shipment/components/shipment/ficha/ShipmentFicha.vue";
import CargoFicha from "@cargo/components/cargo/ficha/CargoFicha.vue";
import { useShipmentStore } from "@shipment/stores/shipment.store";
import { useUiStore as useShipmentUi } from "@shipment/stores/ui.store";
import { useCargoStore } from "@cargo/stores/cargo.store";
import { useUiStore as useCargoUi } from "@cargo/stores/ui.store";

const props = defineProps<{ kind: "shipment" | "cargo"; id: number }>();
const emit = defineEmits<{ close: []; changed: [] }>();

// La página monta un panel por tipo (`:key="kind"`), así que el tipo no cambia en vida del componente.
const ficha = props.kind === "cargo" ? CargoFicha : ShipmentFicha;
const store = props.kind === "cargo" ? useCargoStore() : useShipmentStore();
const ui = props.kind === "cargo" ? useCargoUi() : useShipmentUi();

const id = computed(() => props.id);
const load = () => store.load(props.id);
watch(id, () => void load(), { immediate: true });

onBeforeUnmount(() => {
  ui.closeModal();
  ui.closeAllDrawers();
});
</script>

<style scoped lang="scss">
.cockpit-panel {
  position: sticky;
  top: 72px;
  height: calc(100vh - 96px);
  min-width: 0;
  overflow: hidden;
  border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  border-radius: 8px;
}
.cockpit-panel__theme {
  display: block;
  height: 100%;
}
</style>
