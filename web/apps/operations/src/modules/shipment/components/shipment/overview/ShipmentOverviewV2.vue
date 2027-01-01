<template>
  <div>
    <!-- Dentro de un cargo los tramos ya son pestañas de su cabecera: la banda Recogida·Courier·Entrega sobra. -->
    <ShipmentServiceStrip v-if="!hostCargoId" />
    <div class="cols" :style="{ '--p': String(ui.splitterPct) }">
      <div class="col">
        <IndirizziCard />
        <!-- Medidas y Notas comparten fila con la misma altura; debajo, una sola fila de Extras. -->
        <div class="pair-row">
          <MetricsCard />
          <NoteCard />
        </div>
        <ExtrasCard />
        <MetadatiCard />
      </div>
      <Splitter />
      <div class="col">
        <ServizioCard />
        <CostiCard />
        <ShipmentRelationsCard />
        <VerificheCard />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { inject, ref } from "vue";
import { useUiStore } from "@shipment/stores/ui.store";
import { HOST_CARGO_ID } from "../relations/cargoParent";
import Splitter from "@shipment/components/shell/Splitter.vue";
import ShipmentServiceStrip from "./ShipmentServiceStrip.vue";
import IndirizziCard from "./IndirizziCard.vue";
import MetricsCard from "./MetricsCard.vue";
import ExtrasCard from "./ExtrasCard.vue";
import NoteCard from "./NoteCard.vue";
import MetadatiCard from "./MetadatiCard.vue";
import ServizioCard from "./ServizioCard.vue";
import CostiCard from "./CostiCard.vue";
import VerificheCard from "./VerificheCard.vue";
import ShipmentRelationsCard from "../relations/ShipmentRelationsCard.vue";

const hostCargoId = inject(HOST_CARGO_ID, ref(0));

/**
 * Overview panel v2 — 2 column grid with a resizable splitter between
 * them. Left column carries the entity-management cards (indirizzi /
 * misure / accessori); right column carries the commercial cards
 * (servizio / costi / verifiche). The grid template is owned by
 * mockup2.scss (.cols), and the splitter percentage drives the
 * `--p` CSS variable consumed by the grid template.
 */
const ui = useUiStore();
</script>

<style scoped>
/* Fila de dos bloques lado a lado (Medidas | Accesorios). En columna angosta
   cae a apilado. Cada card ocupa su celda a ancho completo. Paridad con
   CargoOverviewV2. */
.pair-row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  align-items: stretch;
}
.pair-row > * {
  min-width: 0;
}
@media (max-width: 760px) {
  .pair-row {
    grid-template-columns: 1fr;
  }
}
</style>
