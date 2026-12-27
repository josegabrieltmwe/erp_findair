<template>
  <!-- Resumen de una línea de la confirmación con el proveedor (Agora); el detalle y las acciones están en el modal. -->
  <section
    v-if="s.applicable"
    class="card-tmwe"
    :class="{ 'scs--pending': pending }"
  >
    <CardHeader
      :icon="
        pending ? 'mdi-clipboard-alert-outline' : 'mdi-clipboard-check-outline'
      "
      :title="t('shipment.cards.manual_confirmation.title')"
    >
      <template #actions>
        <v-btn
          size="x-small"
          :variant="pending ? 'flat' : 'tonal'"
          :color="pending ? 'warning' : 'primary'"
          @click="ui.openModal('supplier_confirmation')"
        >
          {{
            pending
              ? t("shipment.cards.manual_confirmation.cta_resolve")
              : t("shipment.cards.manual_confirmation.cta_manage")
          }}
        </v-btn>
      </template>
    </CardHeader>

    <div class="scs-chips">
      <v-chip
        v-if="s.confirmation"
        size="small"
        label
        :color="statusColor"
        variant="tonal"
      >
        {{
          t(
            `shipment.cards.manual_confirmation.status_${s.confirmation.status}`,
          )
        }}
      </v-chip>
      <v-chip
        v-if="s.confirmation?.reference"
        size="small"
        label
        variant="tonal"
        prepend-icon="mdi-pound"
      >
        {{ s.confirmation.reference }}
      </v-chip>
      <v-chip
        v-if="s.offer"
        size="small"
        label
        variant="tonal"
        :prepend-icon="modeIconOf(s.offer.mode)"
      >
        {{ t(`shipment.cards.service_info.mode_${s.offer.mode ?? "unknown"}`) }}
      </v-chip>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, watch } from "vue";
import { useI18n } from "vue-i18n";
import CardHeader from "@shipment/components/shell/CardHeader.vue";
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

// Una sola petición por expedición abierta: alimenta este resumen y el modal.
watch(
  () => Number(store.id),
  (id) => void s.load(id),
  { immediate: true },
);
</script>

<style scoped>
.scs-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  padding: 2px 14px 10px;
}
.scs--pending {
  border-left: 3px solid rgb(var(--v-theme-warning));
}
</style>
