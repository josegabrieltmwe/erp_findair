<template>
  <!-- Fila compacta dentro de «Servicio y transportista»: iconos con lo principal de la confirmación del proveedor
       (Agora) y un botón que abre el modal con el detalle y las acciones. -->
  <div v-if="s.applicable" class="scr" :class="{ 'scr--pending': pending }">
    <v-icon
      :icon="statusIcon"
      :color="statusColor"
      size="18"
      class="scr__lead"
    />
    <div class="scr__chips">
      <v-chip
        v-if="s.confirmation"
        size="small"
        label
        :color="statusColor"
        variant="tonal"
        :prepend-icon="statusIcon"
      >
        {{
          t(
            `shipment.cards.manual_confirmation.status_${s.confirmation.status}`,
          )
        }}
      </v-chip>
      <v-chip
        v-if="s.offer"
        size="small"
        label
        variant="tonal"
        :prepend-icon="modeIconOf(s.offer.mode)"
        :title="t('shipment.cards.service_info.mode')"
      >
        {{ t(`shipment.cards.service_info.mode_${s.offer.mode ?? "unknown"}`) }}
      </v-chip>
      <v-chip
        v-if="s.offer && s.offer.transit_days !== null"
        size="small"
        label
        variant="tonal"
        prepend-icon="mdi-timer-sand"
        :title="t('shipment.cards.service_info.transit')"
      >
        {{
          t("shipment.cards.service_info.transit_days", {
            n: s.offer.transit_days,
          })
        }}
      </v-chip>
      <v-chip
        v-if="s.pieces.length"
        size="small"
        label
        variant="tonal"
        prepend-icon="mdi-package-variant-closed"
        :title="t('shipment.modals.supplier_confirmation.tab_pieces')"
      >
        {{ s.pieces.length }}
      </v-chip>
    </div>
    <v-btn
      size="x-small"
      :variant="pending ? 'flat' : 'tonal'"
      :color="pending ? 'warning' : 'primary'"
      class="scr__btn"
      @click="ui.openModal('supplier_confirmation')"
    >
      {{
        pending
          ? t("shipment.cards.manual_confirmation.cta_resolve")
          : t("shipment.cards.manual_confirmation.cta_details")
      }}
    </v-btn>
  </div>
</template>

<script setup lang="ts">
import { computed, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useShipmentStore } from "@shipment/stores/shipment.store";
import { useUiStore } from "@shipment/stores/ui.store";
import { useManualConfirmationStore } from "@shipment/stores/manual_confirmation.store";
import { modeIconOf } from "../modals/supplier/supplierMode";

const { t } = useI18n();
const store = useShipmentStore();
const ui = useUiStore();
const s = useManualConfirmationStore();

const pending = computed(() => s.confirmation?.status === "pending");
const statusColor = computed(() => {
  if (s.confirmation?.status === "confirmed") return "success";
  return s.confirmation?.status === "rejected" ? "error" : "warning";
});
const statusIcon = computed(() => {
  if (s.confirmation?.status === "confirmed") return "mdi-check-circle-outline";
  return s.confirmation?.status === "rejected"
    ? "mdi-close-circle-outline"
    : "mdi-clock-alert-outline";
});

// Una sola petición por expedición abierta: alimenta esta fila y el modal.
watch(
  () => Number(store.id),
  (id) => void s.load(id),
  { immediate: true },
);
</script>

<style scoped>
.scr {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 8px;
  padding: 8px 0 0;
  border-top: 1px solid rgba(var(--v-border-color), 0.12);
}
.scr--pending {
  border-top-color: rgb(var(--v-theme-warning));
}
.scr__lead {
  display: none;
}
.scr__chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  flex: 1;
  min-width: 0;
}
.scr__btn {
  flex: none;
}
</style>
