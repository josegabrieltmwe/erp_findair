<template>
  <section class="card-tmwe">
    <CardHeader
      icon="mdi-tag-multiple-outline"
      :title="t('platform.ops.extras')"
    />

    <!-- Grilla 2 columnas para aprovechar el ancho (antes las 3 filas se
         apilaban en 1 columna dejando espacio muerto a la derecha). El bloque
         de aduana ocupa fila completa por su subtítulo (descripción larga). -->
    <div class="accessori-grid">
      <InfoRow
        icon="mdi-shield-check-outline"
        :title="t('cargo.accessori.insurance')"
        :value="insLabel"
        clickable
        @click="ui.openModal('insurance')"
      />
      <!-- Aduana: una sola fila (antes "Export/Import" y "Aduana" abrían el
           MISMO modal customs). El modal ya contiene los bloques EXPORT/IMPORT
           y el detalle export/import va en el subtítulo. -->
      <InfoRow
        icon="mdi-file-document-outline"
        :title="t('cargo.accessori.customs')"
        :subtitle="customsSubtitle"
        :value="customsLabel"
        clickable
        @click="ui.openModal('customs')"
      />
    </div>

    <!-- Interruptores de cumplimiento (hielo seco, mercancía peligrosa, palé) y declaración DGR, en la misma tarjeta. -->
    <CargoCompliance embedded class="extras-compliance" />
  </section>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { formatAmount } from "@shared/utils/format";
import { storeToRefs } from "pinia";
import { useCargoStore } from "@cargo/stores/cargo.store";
import { useUiStore } from "@cargo/stores/ui.store";
import CargoCompliance from "../accessori/CargoAccessoriCard.vue";
import CardHeader from "@cargo/components/shell/CardHeader.vue";
import InfoRow from "@cargo/components/shell/InfoRow.vue";

const { t, locale } = useI18n();
const store = useCargoStore();
const { cargo } = storeToRefs(store);
const ui = useUiStore();

function fmtMoney(v: unknown, cur: string): string {
  const n = Number(v ?? 0);
  return formatAmount(
    Number.isFinite(n) ? n : 0,
    cur || undefined,
    locale.value,
  );
}

// `id_valuta_dogana` es un FK int a valute.id (1 = EUR), NO una sigla: usarlo
// crudo imprimia "1 500,00" en vez de "€ 500,00" (collaudo 13/11, L9). El
// backend devuelve la sigla ya resuelta en `dogana_valuta`; para el seguro la
// propia columna `id_valuta_assic` es la sigla (varchar). Se descarta cualquier
// valor numerico que se cuele (id sin resolver) y se cae a EUR, igual que
// shipment/overview/AccessoriCard.vue.
function resolveCurrency(resolvedField: string, rawField: string): string {
  const c = cargo.value as Record<string, unknown> | null | undefined;
  for (const field of [resolvedField, rawField]) {
    const v = c?.[field];
    if (v != null && v !== "" && !/^\d+$/.test(String(v))) return String(v);
  }
  return "EUR";
}

const insLabel = computed<string>(() => {
  const v = cargo.value?.assicuraz_imp;
  return fmtMoney(v, resolveCurrency("assic_valuta", "id_valuta_assic"));
});

const customsLabel = computed<string>(() => {
  const v = Number(cargo.value?.dogana_imp ?? 0);
  return v > 0
    ? fmtMoney(v, resolveCurrency("dogana_valuta", "id_valuta_dogana"))
    : "—";
});
const customsSubtitle = computed<string>(() => {
  const desc = cargo.value?.dogana_descri || cargo.value?.contenuto;
  return desc ? String(desc).slice(0, 60) : "";
});
</script>

<style scoped lang="scss">
/* Grilla 2 columnas — aprovecha el ancho de la card (antes 1 columna dejaba
   espacio muerto). El bloque de aduana (subtítulo largo) ocupa fila completa. */
/* Filas apiladas: la card ahora vive a media anchura (junto a Medidas), así que
   una sola columna es lo legible; con `auto-fit` se reparte en 2 solo si hay
   ancho de sobra (p.ej. si el splitter da mucho espacio a la izquierda). */
.accessori-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 6px;
}
.extras-compliance {
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px solid rgba(var(--v-border-color), 0.12);
}
.accessori-grid__full {
  grid-column: 1 / -1;
}
/* Sin línea separadora entre filas (anula el separador global de mockup2). */
.accessori-grid :deep(.inforow + .inforow) {
  border-top: 0;
}
</style>
