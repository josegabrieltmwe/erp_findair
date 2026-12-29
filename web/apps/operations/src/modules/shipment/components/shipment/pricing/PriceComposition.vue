<template>
  <v-skeleton-loader v-if="loading" type="article, table-tbody" />
  <v-alert
    v-else-if="error || !data"
    type="warning"
    density="compact"
    variant="tonal"
  >
    {{ t(`${K}.load_error`) }}
  </v-alert>

  <div v-else>
    <div class="d-flex align-center flex-wrap ga-2 mb-3">
      <v-chip
        size="small"
        variant="tonal"
        :color="differences ? 'warning' : 'success'"
        :prepend-icon="
          differences ? 'mdi-alert-circle-outline' : 'mdi-check-circle-outline'
        "
      >
        {{
          differences
            ? t(`${K}.differs_stored`, { n: differences })
            : t(`${K}.matches_stored`)
        }}
      </v-chip>
      <span class="pc-sub">{{ t(`${K}.recalculated`) }}</span>
    </div>

    <v-row dense>
      <v-col cols="12" :md="data.margins ? 6 : 12">
        <PriceSideCard :title="t(`${K}.sale`)" :side="data.sale" />
      </v-col>
      <v-col v-if="data.margins" cols="12" md="6">
        <PriceSideCard :title="t(`${K}.cost`)" :side="data.cost">
          <div class="mt-2">
            <v-btn
              size="small"
              variant="tonal"
              prepend-icon="mdi-flash-outline"
              :loading="liveLoading"
              @click="loadLive"
            >
              {{ t(`${K}.live_button`) }}
            </v-btn>
            <div class="pc-sub mt-1">{{ t(`${K}.live_hint`) }}</div>

            <v-alert
              v-if="liveMessage"
              type="info"
              density="compact"
              variant="tonal"
              class="mt-2"
            >
              {{ liveMessage }}
            </v-alert>
            <div v-else-if="live?.rates.length" class="mt-2">
              <div
                v-for="(r, i) in live.rates"
                :key="`${r.code}-${i}`"
                class="pc-rate"
                :class="{ 'pc-rate--match': r.matches }"
              >
                <div>
                  <div>{{ r.name || r.code }}</div>
                  <div v-if="r.matches" class="pc-sub">
                    {{ t(`${K}.live_matches`) }}
                  </div>
                </div>
                <div class="pc-num">
                  {{ formatMoney(r.total, r.currency) }}
                  <div class="pc-sub">
                    {{ formatMoney(r.net, r.currency) }} +
                    {{ formatMoney(r.fuel, r.currency) }}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </PriceSideCard>
      </v-col>
    </v-row>

    <template v-if="data.margins">
      <div class="pc-title">
        {{ t(`${K}.margins`) }}
        <span class="pc-sub">
          {{
            t(`${K}.with_fuel`, { sale: formatMoney(data.margins.sale_total) })
          }}
        </span>
      </div>
      <v-row dense>
        <v-col v-for="p in profits" :key="p.key" cols="12" sm="6">
          <div class="pc-profit">
            <div>
              <div class="pc-kicker">{{ t(`${K}.${p.key}`) }}</div>
              <div class="pc-sub">
                {{ t(`${K}.cost`) }} {{ formatMoney(p.value.cost) }}
              </div>
              <div class="pc-sub">
                {{ t(`${K}.legacy`) }}: {{ formatMoney(p.legacy) }}
              </div>
            </div>
            <div
              class="pc-num"
              :class="p.value.profit < 0 ? 'text-error' : 'text-success'"
            >
              <div class="pc-big">{{ formatMoney(p.value.profit) }}</div>
              {{ num(p.value.percent) }}%
            </div>
          </div>
        </v-col>
      </v-row>
    </template>

    <div class="pc-title">{{ t(`${K}.comparison`) }}</div>
    <table class="pc-table">
      <thead>
        <tr>
          <th />
          <th>{{ t(`${K}.stored`) }}</th>
          <th>{{ t(`${K}.now`) }}</th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="row in data.comparison"
          :key="row.key"
          :class="{ 'pc-differs': row.differs }"
        >
          <td>{{ t(`${K}.${row.key}`) }}</td>
          <td>{{ formatMoney(row.stored) }}</td>
          <td>
            {{
              row.recalculated === null ? "—" : formatMoney(row.recalculated)
            }}
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import {
  shipmentPricingService,
  type LiveRates,
  type ShipmentPriceComposition,
} from "@shipment/services/shipment_pricing.service";
import { formatMoneyDisplay as formatMoney } from "@shipment/utils/currency"; // lectura: sigue la moneda de visualización
import PriceSideCard from "./PriceSideCard.vue";

const props = defineProps<{
  data: ShipmentPriceComposition | null;
  loading: boolean;
  error: boolean;
  shipmentId: number;
}>();

const K = "shipment.modals.pricing.composition";
const { t, locale } = useI18n();

const live = ref<LiveRates | null>(null);
const liveLoading = ref(false);
const liveFailed = ref(false);

watch(
  () => props.data,
  () => {
    live.value = null;
    liveFailed.value = false;
  },
);

const differences = computed(
  () => props.data?.comparison.filter((r) => r.differs).length ?? 0,
);

const liveMessage = computed(() => {
  if (liveFailed.value) return t(`${K}.live_error`);
  if (!live.value) return "";
  if (live.value.rates.length) return "";
  return t(
    `${K}.${live.value.error === "NO_RATES_RETURNED" || live.value.success ? "live_none" : "live_error"}`,
  );
});

const profits = computed(() => {
  const m = props.data?.margins;
  if (!m) return [];
  const rows = [
    { key: "expected", value: m.expected, legacy: m.legacy_expected },
  ];
  if (m.real) {
    rows.push({ key: "invoiced", value: m.real, legacy: m.legacy_real ?? 0 });
  }
  return rows;
});

function num(v: number): string {
  return v.toLocaleString(locale.value, { maximumFractionDigits: 2 });
}

async function loadLive(): Promise<void> {
  const shipmentId = props.shipmentId;
  liveLoading.value = true;
  liveFailed.value = false;
  live.value = null;
  try {
    const result = await shipmentPricingService.liveRates(shipmentId);
    if (shipmentId !== props.shipmentId) return;
    live.value = result;
    liveFailed.value = result === null;
  } catch {
    liveFailed.value = true;
  } finally {
    liveLoading.value = false;
  }
}
</script>

<style scoped>
.pc-title {
  font-size: 13px;
  font-weight: 700;
  margin: 16px 0 6px;
}
.pc-sub {
  font-size: 11px;
  font-weight: 400;
  opacity: 0.65;
}
.pc-kicker {
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
}
.pc-num {
  text-align: right;
  white-space: nowrap;
  font-feature-settings: "tnum";
}
.pc-big {
  font-size: 22px;
  font-weight: 700;
}
.pc-profit {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 12px;
  border-radius: 10px;
  border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
}
.pc-rate {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  padding: 4px 8px;
  font-size: 12px;
  border-radius: 6px;
}
.pc-rate--match {
  background: rgba(var(--v-theme-primary), 0.1);
  font-weight: 600;
}
.pc-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}
.pc-table th {
  font-size: 10px;
  text-transform: uppercase;
  opacity: 0.6;
}
.pc-table th,
.pc-table td {
  padding: 4px 8px;
  text-align: right;
  border-bottom: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
}
.pc-table td:first-child {
  text-align: left;
}
.pc-differs {
  background: rgba(var(--v-theme-warning), 0.1);
}
</style>
