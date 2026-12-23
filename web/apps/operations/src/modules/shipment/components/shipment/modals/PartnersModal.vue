<template>
  <ModalWrapper
    name="partners"
    :title="t('shipment.modals.partners.title')"
    icon="mdi-account-multiple-outline"
    :max-width="640"
  >
    <PartnerVisibilityBox
      embedded
      :entity-id="shipment ? Number(shipment.id) : null"
      :service="partnersService"
      :notify="toasts.push"
    />
  </ModalWrapper>
</template>

<script setup lang="ts">
import { useI18n } from "vue-i18n";
import ModalWrapper from "./ModalWrapper.vue";
import PartnerVisibilityBox from "@/components/partners/PartnerVisibilityBox.vue";
import { partnersService } from "@shipment/services/partners.service";
import { useShipmentStore } from "@shipment/stores/shipment.store";
import { useToastStore } from "@shipment/stores/toast.store";
import { storeToRefs } from "pinia";

const { t } = useI18n();
const { shipment } = storeToRefs(useShipmentStore());
const toasts = useToastStore();
</script>
