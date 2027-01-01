<template>
  <section class="card-tmwe">
    <CardHeader
      icon="mdi-currency-eur"
      :title="t('cargo.costi.economy_title')"
      editable
      alt
      @edit="ui.openModal('costi')"
    />

    <!-- Tres cifras en una sola banda: venta, coste del vuelo y margen (este abre su explicación). -->
    <div class="eco" data-testid="cargo-economy">
      <button type="button" class="eco-cell" @click="ui.openModal('costi')">
        <span class="eco-cap">{{ t("cargo.costi.charge") }}</span>
        <span class="eco-val"
          >{{ caricoTotal }} <small>{{ currency }}</small></span
        >
      </button>
      <button type="button" class="eco-cell" @click="ui.openModal('costi')">
        <span class="eco-cap">{{ t("cargo.costi.flight_cost") }}</span>
        <span class="eco-val"
          >{{ costoVoloLabel }} <small>{{ currency }}</small></span
        >
      </button>
      <button
        type="button"
        class="eco-cell"
        :class="`eco-cell--${marginVariant}`"
        :title="t('cargo.margin_explain.button')"
        data-testid="cargo-margin"
        @click="explainOpen = true"
      >
        <span class="eco-cap">{{ t("cargo.costi.margin") }}</span>
        <span class="eco-val">{{ marginLabel }}</span>
      </button>
    </div>

    <!-- Beneficio previsto frente a real en una línea, con el desglose de cargas a un clic. -->
    <div class="profit-line" data-testid="cargo-profit-line">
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
      <v-spacer />
      <v-menu location="bottom end" :close-on-content-click="false">
        <template #activator="{ props: menuProps }">
          <v-btn
            v-bind="menuProps"
            size="x-small"
            variant="text"
            append-icon="mdi-chevron-down"
            data-testid="cargo-loads-btn"
            >{{ t("cargo.costi.loads_detail") }}</v-btn
          >
        </template>
        <v-card min-width="240" class="pa-3">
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
        </v-card>
      </v-menu>
      <v-btn
        size="x-small"
        variant="text"
        icon="mdi-help-circle-outline"
        :title="t('cargo.margin_explain.button')"
        :aria-label="t('cargo.margin_explain.button')"
        @click="explainOpen = true"
      />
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
.eco {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
}
.eco-cell {
  display: flex;
  flex-direction: column;
  gap: 1px;
  padding: 6px 10px;
  border: 0;
  border-radius: 8px;
  background: rgba(var(--v-theme-on-surface), 0.04);
  font: inherit;
  text-align: left;
  cursor: pointer;
  min-width: 0;
}
.eco-cell:hover {
  background: rgba(var(--v-theme-on-surface), 0.08);
}
.eco-cap {
  font-size: 10.5px;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: rgb(var(--v-theme-on-surface-variant));
}
.eco-val {
  font-size: 17px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.eco-val small {
  font-size: 11px;
  font-weight: 400;
  opacity: 0.6;
}
.eco-cell--success .eco-val {
  color: rgb(var(--v-theme-success));
}
.eco-cell--warning .eco-val {
  color: rgb(var(--v-theme-warning));
}
.eco-cell--error .eco-val {
  color: rgb(var(--v-theme-error));
}
.profit-line {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 2px 14px;
  margin-top: 6px;
  padding: 0 2px;
  font-size: 12px;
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
.cb-rows {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12px;
}
.cb-row {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  padding: 2px 0;
}
</style>
