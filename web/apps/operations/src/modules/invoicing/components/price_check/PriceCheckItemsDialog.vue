<template>
  <v-dialog
    :model-value="modelValue"
    max-width="1100"
    scrollable
    @update:model-value="$emit('update:modelValue', $event)"
  >
    <v-card>
      <v-card-title class="text-subtitle-1">
        {{ t(`invoicing.price_check.status.${status}`) }} ({{ total }})
      </v-card-title>
      <v-card-text>
        <v-alert
          v-if="error"
          type="error"
          variant="tonal"
          density="compact"
          class="mb-2"
        >
          {{ error }}
        </v-alert>
        <v-alert
          v-if="stale"
          type="warning"
          variant="tonal"
          density="compact"
          class="mb-2"
        >
          {{ t("invoicing.price_check.stale_after_decision", { n: stale }) }}
        </v-alert>
        <v-progress-linear v-if="loading" indeterminate />
        <v-table density="compact">
          <thead>
            <tr>
              <th>{{ t("invoicing.invoice.client") }}</th>
              <th>{{ t("invoicing.price_check.shipment") }}</th>
              <th>{{ t("invoicing.price_check.service") }}</th>
              <th class="text-end">{{ t("invoicing.price_check.current") }}</th>
              <th class="text-end">{{ t("invoicing.price_check.new") }}</th>
              <th class="text-end">
                {{ t("invoicing.price_check.difference") }}
              </th>
              <th v-if="decidable" />
            </tr>
          </thead>
          <tbody>
            <tr v-for="item in items" :key="item.item_id">
              <td>{{ item.customer_name || `#${item.customer_id}` }}</td>
              <td>
                {{ item.awb || item.shipment_id }}
                <div class="text-caption text-medium-emphasis">
                  {{ day(item.shipment_date) }}
                </div>
              </td>
              <td>
                {{ item.service_name }}
                <div
                  v-if="
                    item.new_weight !== null &&
                    item.new_weight !== item.current_weight
                  "
                  class="text-caption text-medium-emphasis"
                >
                  {{
                    t("invoicing.price_check.weight", {
                      from: number(item.current_weight),
                      to: number(item.new_weight),
                    })
                  }}
                </div>
              </td>
              <td class="text-end">{{ money(item.current_price) }}</td>
              <td class="text-end">{{ money(item.new_price) }}</td>
              <td class="text-end" :class="differenceClass(item)">
                {{ difference(item) }}
              </td>
              <td v-if="decidable" class="text-end text-no-wrap">
                <v-chip v-if="item.decision" size="small" variant="tonal">
                  {{ t(`invoicing.price_check.decision.${item.decision}`) }}
                </v-chip>
                <template v-if="item.decision !== 'APPLY'">
                  <v-btn
                    v-for="d in DECISIONS"
                    :key="d"
                    size="x-small"
                    variant="text"
                    :disabled="saving || item.decision === d"
                    @click="decide(d, { item_ids: [item.item_id] })"
                  >
                    {{ t(`invoicing.price_check.action.${d}`) }}
                  </v-btn>
                </template>
              </td>
            </tr>
          </tbody>
        </v-table>
        <v-pagination
          v-if="pages > 1"
          v-model="page"
          :length="pages"
          density="compact"
          class="mt-2"
        />
      </v-card-text>
      <v-card-actions class="flex-wrap">
        <template v-if="decidable">
          <span class="text-caption ms-2">{{
            t("invoicing.price_check.for_all")
          }}</span>
          <v-btn
            v-for="d in DECISIONS"
            :key="d"
            variant="outlined"
            size="small"
            :disabled="saving || !total"
            @click="decide(d, { all: true })"
          >
            {{ t(`invoicing.price_check.action.${d}`) }}
          </v-btn>
        </template>
        <v-spacer />
        <v-btn variant="text" @click="$emit('update:modelValue', false)">
          {{ t("common.close") }}
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import {
  priceCheckApi,
  type Decision,
  type ItemStatus,
  type PriceCheckItem,
} from "../../services/priceCheck.service";
import { apiErrorText } from "../../services/apiErrorText";

const props = defineProps<{
  modelValue: boolean;
  runId: number;
  status: ItemStatus;
}>();
const emit = defineEmits<{ "update:modelValue": [boolean]; decided: [] }>();

const { t, locale } = useI18n();

const DECISIONS: Decision[] = ["APPLY", "KEEP", "KEEP_AND_LOCK"];

const items = ref<PriceCheckItem[]>([]);
const total = ref(0);
const perPage = ref(100);
const page = ref(1);
const loading = ref(false);
const saving = ref(false);
const error = ref("");
const stale = ref(0);

const decidable = computed(() => props.status === "CHANGED");
const pages = computed(() => Math.ceil(total.value / perPage.value));

async function load(): Promise<void> {
  loading.value = true;
  error.value = "";
  try {
    const res = await priceCheckApi.items(props.runId, {
      status: props.status,
      page: page.value,
    });
    items.value = res.items;
    total.value = res.total;
    perPage.value = res.per_page;
  } catch (e) {
    error.value = apiErrorText(e as { errorCode?: string });
  } finally {
    loading.value = false;
  }
}

async function decide(
  decision: Decision,
  selector: { item_ids?: number[]; all?: boolean },
): Promise<void> {
  saving.value = true;
  error.value = "";
  try {
    const res = await priceCheckApi.decide(props.runId, decision, selector);
    stale.value = res.stale;
    await load();
    emit("decided");
  } catch (e) {
    error.value = apiErrorText(e as { errorCode?: string });
  } finally {
    saving.value = false;
  }
}

watch(
  () => [props.modelValue, props.status, props.runId],
  () => {
    if (!props.modelValue) return;
    page.value = 1;
    stale.value = 0;
    items.value = [];
    total.value = 0;
    void load();
  },
);
watch(page, () => void load());

function money(v: number | null): string {
  return v === null
    ? "—"
    : new Intl.NumberFormat(locale.value, {
        style: "currency",
        currency: "EUR",
      }).format(v);
}
function number(v: number | null): string {
  return v === null ? "—" : new Intl.NumberFormat(locale.value).format(v);
}
function day(v: string | null): string {
  if (!v || v.startsWith("0000")) return "";
  return new Intl.DateTimeFormat(locale.value).format(
    new Date(v.replace(" ", "T")),
  );
}
function delta(item: PriceCheckItem): number | null {
  if (item.new_price === null || item.current_price === null) return null;
  return Math.round((item.new_price - item.current_price) * 100) / 100;
}
function difference(item: PriceCheckItem): string {
  const d = delta(item);
  return d === null ? "—" : `${d > 0 ? "+" : ""}${money(d)}`;
}
function differenceClass(item: PriceCheckItem): string {
  const d = delta(item);
  return !d ? "" : d > 0 ? "text-warning" : "text-info";
}
</script>
