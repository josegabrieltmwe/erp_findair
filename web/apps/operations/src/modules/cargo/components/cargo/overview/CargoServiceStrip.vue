<template>
  <!-- Recogida — Vuelo — Entrega: un tramo sin expedición creada se ve en ámbar y no se puede abrir. -->
  <FichaServiceStrip :nodes="nodes" @select="onSelect" />
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { storeToRefs } from "pinia";
import FichaServiceStrip, {
  type ServiceNode,
} from "@shared/detail/FichaServiceStrip.vue";
import { useCargoStore } from "@cargo/stores/cargo.store";
import {
  useLegPanelsStore,
  type CargoLegRole,
} from "@cargo/stores/leg_panels.store";
import { legShipmentId } from "@cargo/composables/cargoLegs";

const { t } = useI18n();
const { cargo } = storeToRefs(useCargoStore());
const panels = useLegPanelsStore();

const nodes = computed<ServiceNode[]>(() => {
  const leg = (role: CargoLegRole): ServiceNode => {
    const ok = !!legShipmentId(cargo.value, role);
    return {
      key: role,
      label: t(`platform.ops.cargo_step.tab_${role}`),
      ok,
      clickable: ok,
      title: ok ? t(`cargo.legs.show_${role}`) : t(`cargo.legs.none_${role}`),
    };
  };
  return [
    leg("pickup"),
    {
      key: "flight",
      label: t("platform.ops.cargo_step.strip_flight"),
      ok: true,
    },
    leg("delivery"),
  ];
});

function onSelect(key: string): void {
  if (key === "pickup" || key === "delivery") panels.open(key);
}
</script>
