<template>
  <v-skeleton-loader v-if="loading" type="table-tbody" />
  <v-alert
    v-else-if="error || !data"
    type="warning"
    density="compact"
    variant="tonal"
  >
    {{ t(`${K}.load_error`) }}
  </v-alert>

  <div v-else>
    <div class="text-caption text-medium-emphasis mb-3">
      {{ t(`${K}.recalculated`) }}
    </div>

    <v-row dense>
      <v-col
        v-for="s in sides"
        :key="s.key"
        cols="12"
        :md="sides.length > 1 ? 6 : 12"
      >
        <div class="pc-side">
          <div class="text-subtitle-2">{{ t(`${K}.${s.key}`) }}</div>

          <div v-if="!s.side" class="text-caption">
            {{ t(`${K}.no_service`) }}
          </div>
          <div v-else-if="!s.side.steps" class="text-caption">
            {{ t(`${K}.unavailable`) }}
          </div>
          <template v-else>
            <div class="text-caption">
              {{ s.side.service?.name }} · {{ s.side.service?.courier }}
            </div>
            <v-alert
              v-if="!s.side.available"
              type="warning"
              density="compact"
              variant="tonal"
              class="my-1"
            >
              {{ s.side.reason }}
            </v-alert>

            <dl class="pc-facts">
              <template v-for="f in facts(s.side)" :key="f.label">
                <dt>{{ f.label }}</dt>
                <dd>{{ f.value }}</dd>
              </template>
            </dl>

            <v-table density="compact">
              <thead>
                <tr>
                  <th>{{ t(`${K}.step`) }}</th>
                  <th class="text-right">{{ t(`${K}.amount`) }}</th>
                  <th class="text-right">{{ t(`${K}.subtotal`) }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="(step, i) in s.side.steps" :key="i">
                  <td>{{ step.name || t(`${K}.${step.type}`) }}</td>
                  <td class="pc-num">
                    {{ formatMoney(step.amount, s.side.currency) }}
                  </td>
                  <td class="pc-num">
                    {{ formatMoney(step.subtotal, s.side.currency) }}
                  </td>
                </tr>
                <tr v-if="s.side.fuel">
                  <td>
                    {{ t(`${K}.fuel`, { percent: num(s.side.fuel.percent) }) }}
                    <div
                      v-if="s.side.fuel.client_percent"
                      class="text-caption text-medium-emphasis"
                    >
                      {{
                        t(`${K}.fuel_detail`, {
                          service: num(s.side.fuel.service_percent),
                          client: num(s.side.fuel.client_percent),
                        })
                      }}
                    </div>
                  </td>
                  <td class="pc-num">
                    {{ formatMoney(s.side.fuel.amount, s.side.currency) }}
                  </td>
                  <td class="pc-num">
                    {{ formatMoney(s.side.total, s.side.currency) }}
                  </td>
                </tr>
                <tr class="font-weight-bold">
                  <td>{{ t(`${K}.total`) }}</td>
                  <td />
                  <td class="pc-num">
                    {{ formatMoney(s.side.total, s.side.currency) }}
                    <div
                      v-if="s.side.currency !== 'EUR'"
                      class="text-caption text-medium-emphasis"
                    >
                      {{ formatMoney(s.side.total_eur) }}
                    </div>
                  </td>
                </tr>
              </tbody>
            </v-table>
          </template>
        </div>
      </v-col>
    </v-row>

    <div class="text-subtitle-2 mt-4">{{ t(`${K}.comparison`) }}</div>
    <v-table density="compact">
      <thead>
        <tr>
          <th />
          <th class="text-right">{{ t(`${K}.stored`) }}</th>
          <th class="text-right">{{ t(`${K}.now`) }}</th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="row in data.comparison"
          :key="row.key"
          :class="{ 'pc-differs': row.differs }"
        >
          <td>
            <v-icon
              v-if="row.differs"
              icon="mdi-alert-circle-outline"
              color="warning"
              size="14"
              class="mr-1"
            />
            {{ t(`${K}.${row.key}`) }}
          </td>
          <td class="pc-num">{{ formatMoney(row.stored) }}</td>
          <td class="pc-num">
            {{
              row.recalculated === null ? "—" : formatMoney(row.recalculated)
            }}
          </td>
        </tr>
      </tbody>
    </v-table>

    <template v-if="data.margins">
      <div class="text-subtitle-2 mt-4">{{ t(`${K}.margins`) }}</div>
      <div class="text-caption text-medium-emphasis">
        {{
          t(`${K}.with_fuel`, { sale: formatMoney(data.margins.sale_total) })
        }}
      </div>
      <v-table density="compact">
        <thead>
          <tr>
            <th />
            <th class="text-right">{{ t(`${K}.cost`) }}</th>
            <th class="text-right">{{ t(`${K}.margins`) }}</th>
            <th class="text-right">%</th>
            <th class="text-right">{{ t(`${K}.legacy`) }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in profits" :key="row.key">
            <td>{{ t(`${K}.${row.key}`) }}</td>
            <td class="pc-num">{{ formatMoney(row.value.cost) }}</td>
            <td
              class="pc-num"
              :class="row.value.profit < 0 ? 'text-error' : 'text-success'"
            >
              {{ formatMoney(row.value.profit) }}
            </td>
            <td class="pc-num">{{ num(row.value.percent) }}%</td>
            <td class="pc-num">{{ formatMoney(row.legacy) }}</td>
          </tr>
        </tbody>
      </v-table>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import type {
  PriceSide,
  ShipmentPriceComposition,
} from "@shipment/services/shipment_pricing.service";
import { formatMoney } from "@shipment/utils/currency";

const props = defineProps<{
  data: ShipmentPriceComposition | null;
  loading: boolean;
  error: boolean;
}>();

const K = "shipment.modals.pricing.composition";
const { t, locale } = useI18n();

// Without margins the user may not see supplier costs: only the sale side.
const sides = computed(() => {
  if (!props.data) return [];
  const list = [{ key: "sale", side: props.data.sale }];
  if (props.data.margins) list.push({ key: "cost", side: props.data.cost });
  return list;
});

const profits = computed(() => {
  const m = props.data?.margins;
  if (!m) return [];
  const rows = [
    { key: "expected", value: m.expected, legacy: m.legacy_expected },
  ];
  if (m.real) {
    rows.push({
      key: "invoiced",
      value: m.real,
      legacy: m.legacy_real ?? 0,
    });
  }
  return rows;
});

function num(v: number): string {
  return v.toLocaleString(locale.value, { maximumFractionDigits: 2 });
}

// Same dd/mm/yyyy as the shipment header.
function date(iso: string): string {
  return iso.slice(0, 10).split("-").reverse().join("/");
}

function facts(side: PriceSide): { label: string; value: string }[] {
  const out: { label: string; value: string }[] = [];
  const add = (key: string, parts: (string | false | undefined)[]) => {
    const value = parts.filter(Boolean).join(" · ");
    if (value) out.push({ label: t(`${K}.${key}`), value });
  };

  if (side.route) {
    out.push({
      label: date(side.route.date),
      value: `${side.route.origin} → ${side.route.destination}`,
    });
  }
  add(
    "packages",
    (side.route?.packages ?? []).map((p) =>
      [
        `${p.quantity} ×`,
        p.weight > 0 && `${num(p.weight)} kg`,
        p.length + p.width + p.height > 0 &&
          `${num(p.length)}×${num(p.width)}×${num(p.height)} cm`,
      ]
        .filter(Boolean)
        .join(" "),
    ),
  );
  if (side.price_list) {
    add("price_list", [side.price_list.name, side.price_list.currency]);
  }
  if (side.zone) {
    add("zone", [
      [side.zone.code, side.zone.subzone].filter(Boolean).join(" / "),
      side.zone.km > 0 && `${num(side.zone.km)} km`,
      side.zone.remote && t(`${K}.remote`),
      side.zone.south_italy && t(`${K}.south`),
    ]);
  }
  if (side.weight) {
    const w = side.weight;
    add("weight", [
      w.declared > 0 && `${t(`${K}.declared`)} ${num(w.declared)} kg`,
      w.measured > 0 && `${t(`${K}.measured`)} ${num(w.measured)} kg`,
      (w.supplier ?? 0) > 0 &&
        `${t(`${K}.supplier_weight`)} ${num(w.supplier ?? 0)} kg`,
      `${t(`${K}.volumetric`)} ${num(w.volumetric)} kg`,
      w.coefficient > 0 && `${t(`${K}.coefficient`)} ${num(w.coefficient)}`,
      `${t(`${K}.billable`)} ${num(w.billable)} kg`,
      w.minimum_applied && t(`${K}.minimum`),
    ]);
  }
  if (side.bracket) {
    add("bracket", [
      side.bracket.weight > 0 && `${num(side.bracket.weight)} kg`,
      side.bracket.approximate && t(`${K}.approximate`),
      side.bracket.minimum_cost_applied && t(`${K}.min_cost`),
    ]);
  }
  return out;
}
</script>

<style scoped>
.pc-side {
  padding: 8px;
  border-radius: 6px;
  background: rgb(var(--v-theme-surface-variant), 0.25);
}
.pc-facts {
  display: grid;
  grid-template-columns: max-content 1fr;
  gap: 2px 8px;
  margin: 6px 0;
  font-size: 12px;
}
.pc-facts dt {
  opacity: 0.65;
}
.pc-num {
  text-align: right;
  white-space: nowrap;
  font-feature-settings: "tnum";
}
.pc-differs {
  background: rgb(var(--v-theme-warning), 0.08);
}
</style>
