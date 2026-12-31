<template>
  <!-- Línea de servicio del cargo: Recogida — Vuelo — Entrega. Un tramo sin expedición creada se ve apagado. -->
  <div class="css" data-testid="cargo-service-strip" role="list">
    <button
      type="button"
      class="css-n"
      :class="{ 'css-n--ok': pickupId, 'css-n--miss': !pickupId }"
      :disabled="!pickupId"
      :title="
        pickupId ? t('cargo.legs.show_pickup') : t('cargo.legs.none_pickup')
      "
      role="listitem"
      @click="pickupId && panels.open('pickup')"
    >
      <i class="css-d" />{{ t("platform.ops.cargo_step.tab_pickup") }}
    </button>
    <u class="css-l" />
    <span class="css-n css-n--ok" role="listitem">
      <i class="css-d" />{{ t("platform.ops.cargo_step.strip_flight") }}
    </span>
    <u class="css-l" />
    <button
      type="button"
      class="css-n"
      :class="{ 'css-n--ok': deliveryId, 'css-n--miss': !deliveryId }"
      :disabled="!deliveryId"
      :title="
        deliveryId
          ? t('cargo.legs.show_delivery')
          : t('cargo.legs.none_delivery')
      "
      role="listitem"
      @click="deliveryId && panels.open('delivery')"
    >
      <i class="css-d" />{{ t("platform.ops.cargo_step.tab_delivery") }}
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { storeToRefs } from "pinia";
import { useCargoStore } from "@cargo/stores/cargo.store";
import { useLegPanelsStore } from "@cargo/stores/leg_panels.store";
import { legShipmentId } from "@cargo/composables/cargoLegs";

const { t } = useI18n();
const { cargo } = storeToRefs(useCargoStore());
const panels = useLegPanelsStore();
const pickupId = computed(() => legShipmentId(cargo.value, "pickup"));
const deliveryId = computed(() => legShipmentId(cargo.value, "delivery"));
</script>

<style scoped>
.css {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 2px 2px 10px;
  font-size: 12.5px;
}
.css-n {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 2px 8px;
  border: 0;
  border-radius: 12px;
  background: transparent;
  font: inherit;
  color: inherit;
}
button.css-n {
  cursor: pointer;
}
button.css-n:disabled {
  cursor: default;
}
.css-n--ok .css-d {
  background: rgb(var(--v-theme-success));
}
.css-n--miss {
  color: rgb(var(--v-theme-warning));
}
.css-n--miss .css-d {
  background: rgb(var(--v-theme-warning));
}
.css-d {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  display: inline-block;
}
.css-l {
  flex: 0 1 36px;
  height: 2px;
  background: rgba(var(--v-border-color), var(--v-border-opacity));
  text-decoration: none;
}
</style>
