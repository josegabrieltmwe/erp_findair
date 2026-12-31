<template>
  <!-- Recogida — Courier — Entrega: ámbar si falta la dirección o el courier. -->
  <FichaServiceStrip :nodes="nodes" />
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { storeToRefs } from "pinia";
import FichaServiceStrip, {
  type ServiceNode,
} from "@shared/detail/FichaServiceStrip.vue";
import { useShipmentStore } from "@shipment/stores/shipment.store";

const { t } = useI18n();
const { shipment, pickup, destination } = storeToRefs(useShipmentStore());

function hasCity(a: Record<string, unknown> | null, flat: unknown): boolean {
  return String(a?.city ?? flat ?? "").trim() !== "";
}

const nodes = computed<ServiceNode[]>(() => {
  const s = shipment.value as Record<string, unknown> | null;
  const courier = String(
    s?.fornitore_descr ?? s?.id_fornitore_nome ?? s?.id_fornitore_label ?? "",
  ).trim();
  return [
    {
      key: "pickup",
      label: t("platform.ops.cargo_step.tab_pickup"),
      ok: hasCity(
        pickup.value as Record<string, unknown> | null,
        s?.part_citta,
      ),
    },
    {
      key: "courier",
      label: courier || t("platform.ops.cargo_step.strip_courier"),
      ok: courier !== "",
    },
    {
      key: "delivery",
      label: t("platform.ops.cargo_step.tab_delivery"),
      ok: hasCity(
        destination.value as Record<string, unknown> | null,
        s?.dest_citta,
      ),
    },
  ];
});
</script>
