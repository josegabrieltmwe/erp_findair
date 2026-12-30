<template>
  <v-chip v-if="amounts?.length" size="x-small" color="error" variant="tonal" class="mt-1" data-testid="overdue-badge">
    {{ t("home.queue.overdue_balance", { amount: text }) }}
  </v-chip>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import type { OverdueAmount } from "./useOverdueBalances";

const props = defineProps<{ amounts?: OverdueAmount[] }>();
const { t, locale } = useI18n();
// Monedas distintas no se suman: se enseñan una al lado de otra.
const text = computed(() =>
  (props.amounts ?? [])
    .map((a) => new Intl.NumberFormat(locale.value, { style: "currency", currency: a.currency }).format(a.amount))
    .join(" + "),
);
</script>
