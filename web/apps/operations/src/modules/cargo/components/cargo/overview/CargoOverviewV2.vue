<template>
  <div>
    <CargoServiceStrip />
    <div class="cols" :style="{ '--p': String(ui.splitterPct) }">
      <div class="col">
        <CargoIndirizziCard />
        <!-- Medidas y Notas (en pestañas) comparten fila con la misma altura; debajo, la fila de Extras. -->
        <div class="pair-row">
          <CargoMisureCard />
          <CargoNoteCard />
        </div>
        <CargoAccessoriCard />
        <CargoAzioniCard />
      </div>
      <Splitter />
      <div class="col">
        <CargoVoliCard />
        <CargoOfferCard />
        <CargoCostiCard />
        <CargoIntervenirCard />
        <!-- CargoOffersSummaryCard eliminada: la cotización (RFQ a vettori +
           oferta al cliente) es COMUNICACIÓN y vive ahora en el menú
           `CargoQuoteMenu` de la barra superior, junto a chat/documentos.
           La card gastaba una franja del Overview para dos cifras y dos
           accesos que el propio modal ya repetía. -->
        <CargoRelationsCard />
        <CargoVerificheCard />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useUiStore } from "@cargo/stores/ui.store";
import Splitter from "@cargo/components/shell/Splitter.vue";
import CargoServiceStrip from "./CargoServiceStrip.vue";
import CargoIntervenirCard from "./CargoIntervenirCard.vue";
import CargoIndirizziCard from "./CargoIndirizziCard.vue";
import CargoMisureCard from "./CargoMisureCard.vue";
import CargoAccessoriCard from "./CargoAccessoriCard.vue";
import CargoNoteCard from "./CargoNoteCard.vue";
import CargoAzioniCard from "./CargoAzioniCard.vue";
import CargoOfferCard from "./CargoOfferCard.vue";
import CargoVoliCard from "./CargoVoliCard.vue";
import CargoCostiCard from "./CargoCostiCard.vue";
import CargoVerificheCard from "./CargoVerificheCard.vue";
import CargoRelationsCard from "../relations/CargoRelationsCard.vue";

/**
 * Cargo overview V2 — same two-column layout as ShipmentOverviewV2 with
 * a resizable splitter. The right column carries an additional
 * CargoVoliCard (flight legs + MAWB) which is unique to air freight.
 */
const ui = useUiStore();
</script>

<style scoped>
/* Fila de dos bloques lado a lado (Medidas | Accesorios). En columna angosta
   cae a apilado. Cada card ocupa su celda a ancho completo. */
.pair-row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  /* stretch: ambas cards (Medidas | Accesorios) igualan su altura a la más
     alta de la fila. */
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
