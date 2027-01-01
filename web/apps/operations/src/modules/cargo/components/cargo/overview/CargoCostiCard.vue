<template>
  <section class="card-tmwe">
    <CardHeader
      icon="mdi-currency-eur"
      :title="t('cargo.costi.economy_title')"
      editable
      alt
      @edit="ui.openModal('costi')"
    />

    <div class="stat-grid">
      <KpiStat
        icon="mdi-cash-multiple"
        :caption="t('cargo.costi.charge')"
        :value="caricoTotal"
        :unit="currency"
        @click="ui.openModal('costi')"
      />
      <KpiStat
        icon="mdi-receipt"
        :caption="t('cargo.costi.flight_cost')"
        :value="costoVoloLabel"
        :unit="currency"
        @click="ui.openModal('costi')"
      />
      <!--
        El margen abre su propia explicación, no el modal de edición: es el
        KPI sobre el que más se pregunta "¿de dónde sale este número?", y el
        mismo envío puede mostrar dos porcentajes distintos según la pantalla.
      -->
      <KpiStat
        icon="mdi-trending-up"
        :caption="t('cargo.costi.margin')"
        :value="marginLabel"
        :variant="marginVariant"
        @click="explainOpen = true"
      />
    </div>

    <!-- Beneficio del vuelo (antes una tarjeta aparte): previsto frente a real, en una línea. -->
    <div class="profit-line" data-testid="cargo-profit-line">
      <span class="profit-line__label">{{ t("cargo.profit.title") }}</span>
      <span class="profit-line__item">
        {{ t("cargo.profit.forecast") }}
        <b :class="signClass(utilePrevisto)">{{ fmt(utilePrevisto) }}</b>
        <small>{{ pct(utilePrevisto) }}</small>
      </span>
      <span class="profit-line__item">
        {{ t("cargo.profit.real") }}
        <template v-if="costoReale > 0">
          <b :class="signClass(utileReale)">{{ fmt(utileReale) }}</b>
          <small>{{ pct(utileReale) }}</small>
        </template>
        <small v-else>{{ t("cargo.profit.not_booked") }}</small>
      </span>
    </div>

    <details class="cost-breakdown">
      <summary class="text-caption text-medium-emphasis">
        {{ t("cargo.costi.loads_detail") }}
      </summary>
      <div class="cb-rows">
        <div class="cb-row">
          <span>{{ t("cargo.costi.export") }}</span>
          <span>{{ fmt(cargo?.carico_export) }}</span>
        </div>
        <div class="cb-row">
          <span>{{ t("cargo.costi.import") }}</span>
          <span>{{ fmt(cargo?.carico_import) }}</span>
        </div>
        <div class="cb-row">
          <span>{{ t("cargo.costi.flight") }}</span>
          <span>{{ fmt(cargo?.carico_volo) }}</span>
        </div>
        <div v-if="Number(cargo?.carico_extra ?? 0) > 0" class="cb-row">
          <span>{{ t("cargo.costi.extra") }}</span>
          <span>{{ fmt(cargo?.carico_extra) }}</span>
        </div>
      </div>
    </details>

    <div class="cost-actions">
      <!-- Facturar, detalle de precios y post-factura viven en el menú ⋯ de la cabecera (sección Economía). -->
      <!-- Cómo se llega al precio y al %, no sólo cuánto suma cada línea. -->
      <v-btn
        size="small"
        variant="text"
        prepend-icon="mdi-help-circle-outline"
        @click="explainOpen = true"
      >
        {{ t("cargo.margin_explain.button") }}
      </v-btn>
    </div>

    <MarginExplainDialog v-model="explainOpen" />
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import { formatAmount } from "@shared/utils/format";
import { storeToRefs } from "pinia";
import { useCargoStore } from "@cargo/stores/cargo.store";
import { useUiStore } from "@cargo/stores/ui.store";
import CardHeader from "@cargo/components/shell/CardHeader.vue";
import KpiStat from "@cargo/components/shell/KpiStat.vue";
import MarginExplainDialog from "@cargo/components/cargo/pricing/MarginExplainDialog.vue";

/** Diálogo "de dónde sale este %". Local a la tarjeta: no es un modal de la
    ficha (ui.openModal), sólo una explicación de este KPI. */
const explainOpen = ref(false);

const { t, locale } = useI18n();
const store = useCargoStore();
const { cargo } = storeToRefs(store);
const ui = useUiStore();

const currency = computed<string>(
  () => (cargo.value?.id_valuta_cliente as string | undefined) || "EUR",
);

function n(v: unknown): number {
  const x = Number(v ?? 0);
  return Number.isFinite(x) ? x : 0;
}
function fmt(v: unknown): string {
  return formatAmount(n(v), currency.value, locale.value);
}

/** Utilidad derivada del vuelo (no hay columna): precio al cliente menos coste del transportista. */
const caricoVolo = computed(() => n(cargo.value?.carico_volo));
const utilePrevisto = computed(
  () => caricoVolo.value - n(cargo.value?.costo_volo_previsto),
);
const costoReale = computed(() => n(cargo.value?.costo_volo_reale));
const utileReale = computed(() => caricoVolo.value - costoReale.value);
function pct(margin: number): string {
  return caricoVolo.value
    ? `${((margin / caricoVolo.value) * 100).toFixed(1)}%`
    : "—";
}
function signClass(v: number): string {
  return v > 0 ? "is-pos" : v < 0 ? "is-neg" : "";
}

const caricoTotal = computed<string>(() => {
  const total =
    n(cargo.value?.carico_export) +
    n(cargo.value?.carico_import) +
    n(cargo.value?.carico_volo) +
    n(cargo.value?.carico_extra);
  return formatAmount(total, undefined, locale.value);
});

const costoVoloLabel = computed<string>(() => {
  const real = n(cargo.value?.costo_volo_reale);
  const prev = n(cargo.value?.costo_volo_previsto);
  return formatAmount(real > 0 ? real : prev, undefined, locale.value);
});

const marginLabel = computed<string>(() => {
  const totalIn =
    n(cargo.value?.carico_export) +
    n(cargo.value?.carico_import) +
    n(cargo.value?.carico_volo) +
    n(cargo.value?.carico_extra);
  const totalOut =
    n(cargo.value?.costo_volo_reale) || n(cargo.value?.costo_volo_previsto);
  if (totalIn === 0) return "—";
  const margin = totalIn - totalOut;
  const pct = (margin / totalIn) * 100;
  return `${pct.toFixed(1)}%`;
});

const marginVariant = computed<"default" | "success" | "warning" | "error">(
  () => {
    const totalIn =
      n(cargo.value?.carico_export) +
      n(cargo.value?.carico_import) +
      n(cargo.value?.carico_volo) +
      n(cargo.value?.carico_extra);
    const totalOut =
      n(cargo.value?.costo_volo_reale) || n(cargo.value?.costo_volo_previsto);
    if (totalIn === 0) return "default";
    const pct = ((totalIn - totalOut) / totalIn) * 100;
    if (pct >= 15) return "success";
    if (pct >= 5) return "warning";
    return "error";
  },
);
</script>

<style scoped lang="scss">
.stat-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 6px;
}
.profit-line {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 16px;
  margin-top: 8px;
  padding: 6px 8px;
  border-radius: 8px;
  background: rgba(var(--v-theme-on-surface), 0.04);
  font-size: 12px;
}
.profit-line__label {
  font-size: 11px;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  opacity: 0.6;
}
.profit-line__item b {
  margin: 0 4px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.profit-line__item small {
  opacity: 0.6;
}
.is-pos {
  color: rgb(var(--v-theme-success));
}
.is-neg {
  color: rgb(var(--v-theme-error));
}
.cost-breakdown {
  margin-top: 8px;
  padding: 4px 8px;
}
.cb-rows {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-top: 6px;
  font-size: 12px;
}
.cb-row {
  display: flex;
  justify-content: space-between;
  padding: 2px 0;
}
.cost-actions {
  padding: 8px 12px 4px;
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 6px;
}
</style>
