<template>
  <section class="ps">
    <header class="ps-head">
      <div class="ps-head__txt">
        <div class="ps-kicker">{{ title }}</div>
        <div v-if="side?.service" class="ps-service">
          {{ side.service.name }}
          <v-chip size="x-small" variant="tonal" class="ml-1">
            {{ side.service.courier }}
          </v-chip>
        </div>
      </div>
      <div v-if="side?.steps" class="ps-total">
        {{ money(side.total) }}
        <div v-if="side.currency !== 'EUR'" class="ps-sub">
          {{ formatMoney(side.total_eur) }}
        </div>
      </div>
    </header>

    <p v-if="!side" class="ps-sub">{{ t(`${K}.no_service`) }}</p>
    <p v-else-if="!side.steps" class="ps-sub">{{ t(`${K}.unavailable`) }}</p>

    <template v-else>
      <v-alert
        v-if="!side.available"
        type="warning"
        density="compact"
        variant="tonal"
        class="mb-2"
      >
        {{ side.reason }}
      </v-alert>
      <v-alert
        v-if="exceeded.length"
        type="error"
        density="compact"
        variant="tonal"
        class="mb-2"
      >
        {{ t(`${K}.limits_exceeded`) }}:
        {{ exceeded.map((l) => t(`${K}.l_${l.key}`)).join(", ") }}
      </v-alert>

      <div v-if="side.route" class="ps-route">
        <div>
          <v-icon icon="mdi-map-marker-path" size="14" class="mr-1" />
          {{ side.route.origin }} → {{ side.route.destination }}
        </div>
        <div class="ps-sub">{{ date(side.route.date) }} {{ parcels }}</div>
      </div>

      <div class="ps-chips">
        <span v-for="c in chips" :key="c.label" class="ps-chip">
          <span class="ps-chip__lbl">{{ c.label }}</span> {{ c.value }}
        </span>
      </div>

      <div v-if="weights.length" class="ps-weights">
        <div
          v-for="w in weights"
          :key="w.label"
          class="ps-weight"
          :class="{ 'ps-weight--used': w.used }"
        >
          <div class="ps-weight__lbl">{{ w.label }}</div>
          <div class="ps-weight__val">{{ num(w.value) }} kg</div>
        </div>
      </div>

      <table class="ps-ledger">
        <thead>
          <tr>
            <th>{{ t(`${K}.step`) }}</th>
            <th>{{ t(`${K}.amount`) }}</th>
            <th>{{ t(`${K}.subtotal`) }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(step, i) in side.steps" :key="i">
            <td>{{ step.name || t(`${K}.${step.type}`) }}</td>
            <td>{{ money(step.amount) }}</td>
            <td>{{ money(step.subtotal) }}</td>
          </tr>
          <tr v-if="side.fuel">
            <td>
              {{ t(`${K}.fuel`, { percent: num(side.fuel.percent) }) }}
              <div v-if="side.fuel.client_percent" class="ps-sub">
                {{
                  t(`${K}.fuel_detail`, {
                    service: num(side.fuel.service_percent),
                    client: num(side.fuel.client_percent),
                  })
                }}
              </div>
            </td>
            <td>{{ money(side.fuel.amount) }}</td>
            <td>{{ money(side.total) }}</td>
          </tr>
        </tbody>
        <tfoot>
          <tr>
            <td colspan="2">{{ t(`${K}.total`) }}</td>
            <td>{{ money(side.total) }}</td>
          </tr>
        </tfoot>
      </table>

      <v-expansion-panels variant="accordion" multiple class="mt-2">
        <v-expansion-panel v-if="side.checks?.length" elevation="0">
          <v-expansion-panel-title class="ps-panel">
            {{ t(`${K}.checks_title`) }}
            <v-chip size="x-small" variant="tonal" class="ml-2">
              {{
                t(`${K}.checks_summary`, {
                  applied: side.checks.filter((c) => c.applied).length,
                  total: side.checks.length,
                })
              }}
            </v-chip>
          </v-expansion-panel-title>
          <v-expansion-panel-text>
            <div v-for="c in side.checks" :key="c.id" class="ps-row">
              <v-icon
                :icon="
                  c.applied ? 'mdi-check-circle' : 'mdi-minus-circle-outline'
                "
                :color="c.applied ? 'success' : undefined"
                :aria-label="t(`${K}.${c.applied ? 'applied' : 'not_applied'}`)"
                size="14"
              />
              <div>
                <div>{{ c.name }}</div>
                <div class="ps-sub">{{ condition(c) }}</div>
              </div>
            </div>
          </v-expansion-panel-text>
        </v-expansion-panel>

        <v-expansion-panel v-if="side.limits?.length" elevation="0">
          <v-expansion-panel-title class="ps-panel">
            {{ t(`${K}.limits_title`) }}
            <v-chip
              size="x-small"
              variant="tonal"
              class="ml-2"
              :color="exceeded.length ? 'error' : 'success'"
            >
              {{
                t(`${K}.${exceeded.length ? "limits_exceeded" : "limits_ok"}`)
              }}
            </v-chip>
          </v-expansion-panel-title>
          <v-expansion-panel-text>
            <table class="ps-ledger">
              <thead>
                <tr>
                  <th />
                  <th>{{ t(`${K}.shipment_value`) }}</th>
                  <th>{{ t(`${K}.limit`) }}</th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="l in side.limits"
                  :key="l.key"
                  :class="{ 'text-error': l.exceeded }"
                >
                  <td>{{ t(`${K}.l_${l.key}`) }}</td>
                  <td>{{ num(l.value) }} {{ unit(l.key) }}</td>
                  <td>{{ num(l.limit) }} {{ unit(l.key) }}</td>
                </tr>
              </tbody>
            </table>
          </v-expansion-panel-text>
        </v-expansion-panel>
      </v-expansion-panels>

      <slot />
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import type {
  PriceCheck,
  PriceSide,
} from "@shipment/services/shipment_pricing.service";
import { formatMoneyDisplay as formatMoney } from "@shipment/utils/currency"; // lectura: sigue la moneda de visualización

const props = defineProps<{ title: string; side: PriceSide | null }>();

const K = "shipment.modals.pricing.composition";
const { t, locale } = useI18n();

// Dimension and operator of each threshold the API may send.
const CONDITIONS: Record<string, [string, string]> = {
  weight_from: ["weight", "≥"],
  weight_to: ["weight", "≤"],
  side_from: ["side", "≥"],
  second_side_from: ["second_side", "≥"],
  side_over: ["side", ">"],
  second_side_over: ["second_side", ">"],
  third_side_over: ["third_side", ">"],
  girth_from: ["girth", "≥"],
  girth_to: ["girth", "≤"],
  length_girth_from: ["length_girth", "≥"],
  length_girth_to: ["length_girth", "≤"],
  packages_over: ["packages", ">"],
};

const exceeded = computed(() =>
  (props.side?.limits ?? []).filter((l) => l.exceeded),
);

function num(v: number): string {
  return v.toLocaleString(locale.value, { maximumFractionDigits: 2 });
}

// Amounts are in the currency of the price list.
function money(v: number | undefined): string {
  return formatMoney(v, props.side?.currency);
}

// Same dd/mm/yyyy as the shipment header.
function date(iso: string): string {
  return iso.slice(0, 10).split("-").reverse().join("/");
}

function unit(key: string): string {
  return key.endsWith("weight") ? "kg" : "cm";
}

// A minimum and a maximum of the same dimension are one range, not two
// alternatives: the engine evaluates them together.
function condition(c: PriceCheck): string {
  const byDim = new Map<string, { op: string; value: number }[]>();
  for (const { key, value } of c.conditions) {
    const [dim, op] = CONDITIONS[key] ?? ["weight", "≥"];
    byDim.set(dim, [...(byDim.get(dim) ?? []), { op, value }]);
  }
  return [...byDim]
    .map(([dim, bounds]) => {
      const u = dim === "packages" ? "" : dim === "weight" ? " kg" : " cm";
      const range =
        bounds.length > 1
          ? `${num(bounds[0].value)}–${num(bounds[1].value)}`
          : `${bounds[0].op} ${num(bounds[0].value)}`;
      return `${t(`${K}.c_${dim}`)} ${range}${u}`;
    })
    .join(c.any ? ` ${t(`${K}.or`)} ` : " + ");
}

const parcels = computed(() =>
  (props.side?.route?.packages ?? [])
    .map((p) => {
      const size =
        p.length + p.width + p.height > 0
          ? ` ${num(p.length)}×${num(p.width)}×${num(p.height)} cm`
          : "";
      const kg = p.weight > 0 ? ` ${num(p.weight)} kg` : "";
      return `· ${p.quantity} ×${kg}${size}`;
    })
    .join(" "),
);

const chips = computed(() => {
  const s = props.side;
  const out: { label: string; value: string }[] = [];
  if (!s) return out;
  const add = (key: string, parts: (string | false | undefined)[]) => {
    const value = parts.filter(Boolean).join(" · ");
    if (value) out.push({ label: t(`${K}.${key}`), value });
  };
  if (s.price_list) {
    add("price_list", [s.price_list.name, s.price_list.currency]);
  }
  if (s.zone) {
    add("zone", [
      [s.zone.code, s.zone.subzone].filter(Boolean).join(" / "),
      s.zone.km > 0 && `${num(s.zone.km)} km`,
      s.zone.remote && t(`${K}.remote`),
      s.zone.south_italy && t(`${K}.south`),
    ]);
  }
  if (s.bracket) {
    add("bracket", [
      s.bracket.weight > 0 && `${num(s.bracket.weight)} kg`,
      s.bracket.approximate && t(`${K}.approximate`),
      s.bracket.minimum_cost_applied && t(`${K}.min_cost`),
    ]);
  }
  return out;
});

// Every weight source; the highlighted one is what the price is based on.
const weights = computed(() => {
  const w = props.side?.weight;
  if (!w) return [];
  const sources = [
    { label: t(`${K}.declared`), value: w.declared },
    { label: t(`${K}.measured`), value: w.measured },
    { label: t(`${K}.supplier_weight`), value: w.supplier ?? 0 },
    {
      label:
        w.coefficient > 0
          ? `${t(`${K}.volumetric`)} ÷${num(w.coefficient)}`
          : t(`${K}.volumetric`),
      value: w.volumetric,
    },
  ]
    .filter((s) => s.value > 0)
    .map((s) => ({ ...s, used: false }));
  sources.push({
    label: w.minimum_applied
      ? `${t(`${K}.billable`)} · ${t(`${K}.minimum`)}`
      : t(`${K}.billable`),
    value: w.billable,
    used: true,
  });
  return sources;
});
</script>

<style scoped>
.ps {
  border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  border-radius: 10px;
  padding: 12px;
  height: 100%;
}
.ps-head {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 8px;
}
.ps-kicker {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: rgb(var(--v-theme-primary));
}
.ps-service {
  font-size: 13px;
  font-weight: 600;
}
.ps-total {
  text-align: right;
  font-size: 22px;
  font-weight: 700;
  white-space: nowrap;
  font-feature-settings: "tnum";
}
.ps-sub {
  font-size: 11px;
  font-weight: 400;
  opacity: 0.65;
}
.ps-route {
  font-size: 12px;
  margin-bottom: 8px;
}
.ps-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-bottom: 8px;
}
.ps-chip {
  font-size: 12px;
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(var(--v-theme-on-surface), 0.05);
}
.ps-chip__lbl {
  opacity: 0.6;
}
.ps-weights {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 10px;
}
.ps-weight {
  flex: 1 1 80px;
  padding: 4px 8px;
  border-radius: 6px;
  background: rgba(var(--v-theme-on-surface), 0.04);
}
.ps-weight--used {
  background: rgba(var(--v-theme-primary), 0.1);
  color: rgb(var(--v-theme-primary));
}
.ps-weight__lbl {
  font-size: 10px;
  text-transform: uppercase;
  opacity: 0.7;
}
.ps-weight__val {
  font-size: 14px;
  font-weight: 700;
  font-feature-settings: "tnum";
}
.ps-ledger {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}
.ps-ledger th {
  font-size: 10px;
  text-transform: uppercase;
  opacity: 0.6;
  font-weight: 600;
}
.ps-ledger th,
.ps-ledger td {
  padding: 5px 4px;
  text-align: right;
  vertical-align: top;
  border-bottom: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
}
.ps-ledger th:first-child,
.ps-ledger td:first-child {
  text-align: left;
}
.ps-ledger td:not(:first-child) {
  white-space: nowrap;
  font-feature-settings: "tnum";
}
.ps-ledger tfoot td {
  font-weight: 700;
  border-bottom: 0;
}
.ps-panel {
  font-size: 12px;
  font-weight: 600;
  min-height: 36px;
  padding: 0 4px;
}
.ps-row {
  display: flex;
  gap: 8px;
  align-items: flex-start;
  font-size: 12px;
  padding: 3px 0;
}
</style>
