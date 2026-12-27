<template>
  <ModalWrapper
    name="supplier_confirmation"
    :title="t('shipment.modals.supplier_confirmation.title')"
    icon="mdi-clipboard-check-outline"
    :max-width="720"
  >
    <v-tabs v-model="tab" density="compact" class="mb-3">
      <v-tab v-if="s.confirmation" value="confirmation">
        {{ t("shipment.modals.supplier_confirmation.tab_confirmation") }}
      </v-tab>
      <v-tab v-if="s.offer" value="service">
        {{ t("shipment.modals.supplier_confirmation.tab_service") }}
      </v-tab>
      <v-tab v-if="s.pieces.length" value="pieces">
        {{ t("shipment.modals.supplier_confirmation.tab_pieces") }}
      </v-tab>
    </v-tabs>

    <v-window v-model="tab">
      <v-window-item value="confirmation">
        <SupplierConfirmationPanel />
      </v-window-item>
      <v-window-item value="service">
        <SupplierServicePanel />
      </v-window-item>
      <v-window-item value="pieces">
        <SupplierPiecesPanel />
      </v-window-item>
    </v-window>

    <!-- Las acciones se aplican al momento contra el API: no hay borrador que guardar o cancelar. -->
    <template #actions>
      <v-spacer />
      <v-btn variant="text" @click="ui.closeModal()">
        {{ t("shipment.modals.supplier_confirmation.close") }}
      </v-btn>
    </template>
  </ModalWrapper>
</template>

<script setup lang="ts">
import { ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import ModalWrapper from "./ModalWrapper.vue";
import SupplierConfirmationPanel from "./supplier/SupplierConfirmationPanel.vue";
import SupplierServicePanel from "./supplier/SupplierServicePanel.vue";
import SupplierPiecesPanel from "./supplier/SupplierPiecesPanel.vue";
import { useUiStore } from "@shipment/stores/ui.store";
import { useManualConfirmationStore } from "@shipment/stores/manual_confirmation.store";

const { t } = useI18n();
const ui = useUiStore();
const s = useManualConfirmationStore();

const tab = ref("confirmation");

// Al abrir: la pestaña de confirmación si la hay (es lo que hay que resolver); si no, la primera disponible.
watch(
  () => ui.activeModal === "supplier_confirmation",
  (open) => {
    if (!open) return;
    tab.value = s.confirmation
      ? "confirmation"
      : s.offer
        ? "service"
        : "pieces";
  },
);
</script>
