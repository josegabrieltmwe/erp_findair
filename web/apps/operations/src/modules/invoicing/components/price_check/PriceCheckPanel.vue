<template>
  <div class="price-check">
    <div class="d-flex align-center flex-wrap ga-3">
      <v-btn
        variant="tonal"
        color="primary"
        prepend-icon="mdi-calculator-variant"
        :loading="check.starting.value"
        :disabled="disabled || check.running.value"
        @click="check.start(body)"
      >
        {{
          run
            ? t("invoicing.price_check.again")
            : t("invoicing.price_check.start")
        }}
      </v-btn>
      <span v-if="!run" class="text-body-2 text-medium-emphasis">
        {{ t("invoicing.price_check.required") }}
      </span>
      <span v-else-if="!check.running.value" class="text-body-2">
        {{ t("invoicing.price_check.reviewed", { n: run.total }) }}
      </span>
    </div>

    <v-alert
      v-if="check.error.value"
      type="error"
      variant="tonal"
      density="compact"
    >
      {{ check.error.value }}
    </v-alert>

    <template v-if="run">
      <div v-if="check.running.value">
        <v-progress-linear
          :model-value="percent(run)"
          height="10"
          rounded
          color="primary"
        />
        <div class="text-caption mt-1">
          {{
            t("invoicing.price_check.progress", {
              done: run.done,
              total: run.total,
            })
          }}
        </div>
      </div>

      <v-alert
        v-if="run.stalled"
        type="warning"
        variant="tonal"
        density="compact"
      >
        {{ t("invoicing.price_check.stalled") }}
      </v-alert>
      <v-alert
        v-if="check.gaveUp.value"
        type="warning"
        variant="tonal"
        density="compact"
      >
        {{ t(`invoicing.price_check.gave_up_${check.gaveUp.value}`) }}
        <v-btn size="small" variant="text" @click="check.refresh()">
          {{ t("invoicing.price_check.check_again") }}
        </v-btn>
      </v-alert>
      <v-alert
        v-if="run.status === 'EXPIRED'"
        type="warning"
        variant="tonal"
        density="compact"
      >
        {{ t("invoicing.errors.PRICE_CHECK_EXPIRED") }}
      </v-alert>

      <v-alert
        v-if="changed"
        type="warning"
        variant="tonal"
        density="compact"
        icon="mdi-swap-vertical"
      >
        <div>
          {{
            t("invoicing.price_check.variations", {
              n: changed,
              up: money(run.increase),
              down: money(run.decrease),
              pending: undecidedTotal(run),
            })
          }}
        </div>
        <v-btn
          size="small"
          variant="outlined"
          class="mt-2"
          @click="openItems('CHANGED')"
        >
          {{ t("invoicing.price_check.review") }}
        </v-btn>
      </v-alert>
      <v-alert
        v-else-if="!check.running.value && run.status === 'READY'"
        type="success"
        variant="tonal"
        density="compact"
      >
        {{ t("invoicing.price_check.no_variations") }}
      </v-alert>

      <div class="d-flex flex-wrap ga-2">
        <v-chip
          v-for="status in OTHER"
          v-show="run.by_status[status]"
          :key="status"
          size="small"
          variant="tonal"
          :color="
            status === 'ZERO_AMOUNT' || status === 'STALE'
              ? 'warning'
              : undefined
          "
          @click="openItems(status)"
        >
          {{ t(`invoicing.price_check.status.${status}`) }}:
          {{ run.by_status[status] }}
        </v-chip>
      </div>
    </template>

    <PriceCheckItemsDialog
      v-if="run"
      v-model="dialog"
      :run-id="run.run_id"
      :status="dialogStatus"
      @decided="onDecided"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import type { PriceCheck } from "../../composables/usePriceCheck";
import { percent, undecidedTotal } from "../../services/priceCheck.logic";
import type { ItemStatus } from "../../services/priceCheck.service";
import PriceCheckItemsDialog from "./PriceCheckItemsDialog.vue";

const props = defineProps<{
  check: PriceCheck;
  /** Cuerpo para crear la revisión: periodo y filtros de lo que se va a emitir. */
  body: Record<string, unknown>;
  disabled?: boolean;
}>();
const emit = defineEmits<{ decided: [] }>();

const { t, locale } = useI18n();

const OTHER: ItemStatus[] = [
  "STALE",
  "ZERO_AMOUNT",
  "NO_PRICE",
  "LIVE_QUOTE",
  "LOCKED",
  "EXCLUDED",
];

const run = computed(() => props.check.run.value);
const changed = computed(() => run.value?.by_status.CHANGED ?? 0);
const dialog = ref(false);
const dialogStatus = ref<ItemStatus>("CHANGED");

function money(v: number): string {
  return new Intl.NumberFormat(locale.value, {
    style: "currency",
    currency: "EUR",
  }).format(v);
}
function openItems(status: ItemStatus): void {
  dialogStatus.value = status;
  dialog.value = true;
}
async function onDecided(): Promise<void> {
  await props.check.refresh();
  emit("decided");
}
</script>

<style scoped>
.price-check {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
</style>
