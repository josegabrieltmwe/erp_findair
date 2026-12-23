<template>
  <ModalWrapper
    name="partners"
    :title="t('cargo.modal.partners')"
    icon="mdi-account-multiple"
    :max-width="640"
  >
    <PartnerVisibilityBox
      embedded
      :entity-id="cargo ? Number(cargo.id) : null"
      :service="partnersService"
      :notify="toasts.push"
    />
    <template #actions>
      <v-btn variant="text" @click="ui.closeModal()">{{
        t("common.close")
      }}</v-btn>
    </template>
  </ModalWrapper>
</template>

<script setup lang="ts">
import { useI18n } from "vue-i18n";
import { useUiStore } from "@cargo/stores/ui.store";
import ModalWrapper from "./ModalWrapper.vue";
import PartnerVisibilityBox from "@/components/partners/PartnerVisibilityBox.vue";
import { partnersService } from "@cargo/services/partners.service";
import { useCargoStore } from "@cargo/stores/cargo.store";
import { useToastStore } from "@cargo/stores/toast.store";
import { storeToRefs } from "pinia";
const { t } = useI18n();
const ui = useUiStore();
const { cargo } = storeToRefs(useCargoStore());
const toasts = useToastStore();
</script>
