<template>
  <div v-if="s.offer">
    <InfoRow
      :icon="modeIcon"
      :title="t('shipment.cards.service_info.mode')"
      :value="modeLabel"
    />
    <InfoRow
      v-if="s.offer.transit_days !== null"
      icon="mdi-timer-sand"
      :title="t('shipment.cards.service_info.transit')"
      :value="
        t('shipment.cards.service_info.transit_days', {
          n: s.offer.transit_days,
        })
      "
    />
    <InfoRow
      v-if="s.offer.valid_to"
      icon="mdi-calendar-check-outline"
      :title="t('shipment.cards.service_info.valid_to')"
      :value="s.offer.valid_to"
    />
    <InfoRow
      v-if="s.offer.owners.length"
      icon="mdi-domain"
      :title="t('shipment.cards.service_info.carriers')"
      :value="s.offer.owners.join(', ')"
    />
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import InfoRow from "@shipment/components/shell/InfoRow.vue";
import { useManualConfirmationStore } from "@shipment/stores/manual_confirmation.store";
import { modeIconOf } from "./supplierMode";

const { t } = useI18n();
const s = useManualConfirmationStore();

const modeIcon = computed(() => modeIconOf(s.offer?.mode));
const modeLabel = computed(() =>
  t(`shipment.cards.service_info.mode_${s.offer?.mode ?? "unknown"}`),
);
</script>
