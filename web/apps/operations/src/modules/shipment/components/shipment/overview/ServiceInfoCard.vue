<template>
  <!-- Solo personal y proveedores de confirmación manual (Agora): por qué medio viaja y datos de la oferta elegida. -->
  <section v-if="offer" class="card-tmwe">
    <CardHeader
      :icon="modeIcon"
      :title="t('shipment.cards.service_info.title')"
    />
    <InfoRow
      :icon="modeIcon"
      :title="t('shipment.cards.service_info.mode')"
      :value="modeLabel"
    />
    <InfoRow
      v-if="offer.transit_days !== null"
      icon="mdi-timer-sand"
      :title="t('shipment.cards.service_info.transit')"
      :value="
        t('shipment.cards.service_info.transit_days', { n: offer.transit_days })
      "
    />
    <InfoRow
      v-if="offer.valid_to"
      icon="mdi-calendar-check-outline"
      :title="t('shipment.cards.service_info.valid_to')"
      :value="offer.valid_to"
    />
    <InfoRow
      v-if="offer.owners.length"
      icon="mdi-domain"
      :title="t('shipment.cards.service_info.carriers')"
      :value="offer.owners.join(', ')"
    />
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useShipmentStore } from "@shipment/stores/shipment.store";
import CardHeader from "@shipment/components/shell/CardHeader.vue";
import InfoRow from "@shipment/components/shell/InfoRow.vue";
import {
  manualConfirmationService,
  type SupplierOfferInfo,
} from "@shipment/services/manual_confirmation.service";

const { t } = useI18n();
const store = useShipmentStore();

const offer = ref<SupplierOfferInfo | null>(null);

const ICONS: Record<string, string> = {
  air: "mdi-airplane",
  rail: "mdi-train",
  road: "mdi-truck-outline",
  parcel: "mdi-package-variant-closed",
};

const modeIcon = computed(
  () => ICONS[offer.value?.mode ?? ""] ?? "mdi-help-circle-outline",
);
const modeLabel = computed(() =>
  t(`shipment.cards.service_info.mode_${offer.value?.mode ?? "unknown"}`),
);

async function load(id: number): Promise<void> {
  offer.value = null;
  if (!id) return;
  try {
    const res = await manualConfirmationService.get(id);
    // Otra expedición pudo abrirse mientras llegaba la respuesta.
    if (Number(store.id) !== id) return;
    offer.value = res.data?.offer ?? null;
  } catch {
    // Sin los datos la tarjeta no se muestra; la ficha sigue funcionando.
  }
}

watch(
  () => Number(store.id),
  (id) => void load(id),
  { immediate: true },
);
</script>
