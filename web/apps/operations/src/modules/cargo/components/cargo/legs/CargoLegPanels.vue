<template>
  <!--
    Tramo del cargo (recogida o entrega) como pestaña: la ficha de su expedición (ShipmentFicha, modo panel) dentro de
    la propia ficha del cargo. Sustituye a las ventanas apiladas. Comparte el shipment.store: solo hay un tramo abierto.
    La pestaña se elige en la cabecera (leg_panels.store); «Cargo» es openRole = null y entonces no se pinta nada aquí.
  -->
  <div
    v-if="panels.openRole"
    class="leg-tab"
    :data-testid="`cargo-leg-tab-${panels.openRole}`"
  >
    <ShipmentFicha
      mode="panel"
      headless
      :view-id="legId(panels.openRole)"
      @close="panels.close()"
      @retry="loadLeg"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent, provide, watch } from "vue";
import { useCargoStore } from "@cargo/stores/cargo.store";
import { useUiStore } from "@cargo/stores/ui.store";
import {
  useLegPanelsStore,
  type CargoLegRole,
} from "@cargo/stores/leg_panels.store";
import { legShipmentId } from "@cargo/composables/cargoLegs";
import { useShipmentStore } from "@shipment/stores/shipment.store";
import { HOST_CARGO_ID } from "@shipment/components/shipment/relations/cargoParent";

// El detalle de expedición pesa: no entra en el bundle de la ficha hasta que se abre un tramo.
const ShipmentFicha = defineAsyncComponent(
  () => import("@shipment/components/shipment/ficha/ShipmentFicha.vue"),
);

const cargo = useCargoStore();
const panels = useLegPanelsStore();
const ui = useUiStore();
const shipmentStore = useShipmentStore();

// Dentro de estos paneles la expedición no necesita enlazar con el cargo que ya se está viendo.
provide(
  HOST_CARGO_ID,
  computed(() => Number(cargo.id) || 0),
);

function legId(role: CargoLegRole): number | null {
  return legShipmentId(cargo.cargo, role);
}

/** Carga la expedición del tramo en el store compartido (si no es ya la que hay). */
async function loadLeg(): Promise<void> {
  const role = panels.openRole;
  const id = role ? legId(role) : null;
  if (id == null) return;
  if (
    shipmentStore.id &&
    Number(shipmentStore.id) === id &&
    shipmentStore.shipment
  )
    return;
  await shipmentStore.load(id);
}
watch(
  () =>
    [panels.openRole, panels.openRole ? legId(panels.openRole) : null] as const,
  ([role]) => {
    if (role) void loadLeg();
  },
  { immediate: true },
);

// Al ocultar un panel se relee la cabecera del cargo (los importes pueden haber cambiado al operar el tramo).
watch(
  () => panels.openRole,
  (now, before) => {
    if (before && !now) void cargo.refreshQuiet();
  },
);
// El chat es el otro panel lateral de la ficha (derecha): no se muestra a la vez que un tramo. Abrir uno cierra el otro.
watch(
  () => ui.chatOpen,
  (open) => {
    if (open) panels.close();
  },
);
watch(
  () => panels.openRole,
  (role) => {
    if (role && ui.chatOpen) ui.closeAllDrawers();
  },
);
// Otro cargo: se cierra lo que hubiera abierto.
watch(
  () => cargo.id,
  () => panels.close(),
);
</script>

<style scoped>
/* La ficha del tramo va dentro del cuerpo del cargo: un solo scroll, el del cargo. */
.leg-tab :deep(.ficha) {
  height: auto;
}
.leg-tab :deep(.ficha-body) {
  overflow: visible;
  padding-inline: 0;
}
</style>
