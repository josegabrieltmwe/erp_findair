<template>
  <div v-if="s.confirmation">
    <v-alert :type="alertType" variant="tonal" density="compact" class="mb-2">
      {{
        t(`shipment.cards.manual_confirmation.status_${s.confirmation.status}`)
      }}
    </v-alert>

    <SupplierInfoRow
      v-if="s.confirmation.reference"
      icon="mdi-pound"
      :title="t('shipment.cards.manual_confirmation.reference')"
      :value="s.confirmation.reference"
    />
    <v-alert
      v-if="s.confirmation.cancelled === false"
      type="error"
      variant="tonal"
      density="compact"
      class="mb-2"
    >
      {{ t("shipment.cards.manual_confirmation.not_cancelled") }}
    </v-alert>
    <SupplierInfoRow
      v-if="s.confirmation.client_message"
      icon="mdi-message-text-outline"
      :title="t('shipment.cards.manual_confirmation.client_message')"
      :value="s.confirmation.client_message"
    />
    <SupplierInfoRow
      v-if="s.confirmation.refunded"
      icon="mdi-cash-refund"
      :title="t('shipment.cards.manual_confirmation.refunded')"
      :value="s.confirmation.refunded"
    />
    <SupplierInfoRow
      v-if="s.confirmation.note"
      icon="mdi-note-text-outline"
      :title="t('shipment.cards.manual_confirmation.note')"
      :value="s.confirmation.note"
    />

    <template v-if="s.canResolve || s.canChangeAwb">
      <v-text-field
        v-model="awb"
        :label="t('shipment.cards.manual_confirmation.awb')"
        :hint="t('shipment.cards.manual_confirmation.awb_hint')"
        persistent-hint
        density="compact"
        variant="outlined"
        maxlength="30"
        class="mb-2 mt-2"
      />
    </template>

    <div v-if="s.canChangeAwb" class="d-flex justify-end">
      <v-btn
        size="small"
        variant="text"
        color="primary"
        :loading="s.saving === 'change_awb'"
        :disabled="!awb.trim() || s.saving !== null"
        @click="send('change_awb')"
      >
        {{ t("shipment.cards.manual_confirmation.change_awb") }}
      </v-btn>
    </div>

    <template v-if="s.canResolve">
      <v-textarea
        v-model="clientMessage"
        :label="t('shipment.cards.manual_confirmation.client_message')"
        :hint="t('shipment.cards.manual_confirmation.client_message_hint')"
        persistent-hint
        density="compact"
        variant="outlined"
        rows="2"
        maxlength="500"
        class="mb-2"
      />
      <v-text-field
        v-model="note"
        :label="t('shipment.cards.manual_confirmation.note')"
        density="compact"
        variant="outlined"
        maxlength="500"
        hide-details="auto"
        class="mb-2"
      />

      <v-alert
        v-if="confirmingReject"
        type="warning"
        variant="tonal"
        density="compact"
        class="mb-2"
      >
        {{ t("shipment.cards.manual_confirmation.reject_warning") }}
        <div v-if="s.refund">
          {{
            t("shipment.cards.manual_confirmation.reject_refund", {
              amount: s.refund,
            })
          }}
        </div>
      </v-alert>

      <div class="d-flex justify-end ga-2">
        <template v-if="confirmingReject">
          <v-btn
            size="small"
            variant="text"
            :disabled="s.saving !== null"
            @click="confirmingReject = false"
          >
            {{ t("shipment.cards.manual_confirmation.back") }}
          </v-btn>
          <v-btn
            size="small"
            variant="flat"
            color="error"
            :loading="s.saving === 'rejected'"
            :disabled="!clientMessage.trim() || s.saving !== null"
            @click="send('rejected')"
          >
            {{ t("shipment.cards.manual_confirmation.reject_confirm") }}
          </v-btn>
        </template>
        <template v-else>
          <v-btn
            size="small"
            variant="text"
            color="error"
            :disabled="!clientMessage.trim() || s.saving !== null"
            @click="confirmingReject = true"
          >
            {{ t("shipment.cards.manual_confirmation.reject") }}
          </v-btn>
          <v-btn
            size="small"
            variant="flat"
            color="primary"
            :loading="s.saving === 'confirmed'"
            :disabled="!awb.trim() || s.saving !== null"
            @click="send('confirmed')"
          >
            {{ t("shipment.cards.manual_confirmation.confirm") }}
          </v-btn>
        </template>
      </div>
    </template>

    <v-alert
      v-if="s.errorKey"
      type="error"
      variant="tonal"
      density="compact"
      class="mt-2"
    >
      {{ t(`shipment.cards.manual_confirmation.${s.errorKey}`) }}
    </v-alert>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import SupplierInfoRow from "./SupplierInfoRow.vue";
import { useManualConfirmationStore } from "@shipment/stores/manual_confirmation.store";
import type { ManualConfirmationDecision } from "@shipment/services/manual_confirmation.service";

const { t } = useI18n();
const s = useManualConfirmationStore();

const awb = ref("");
const clientMessage = ref("");
const note = ref("");
const confirmingReject = ref(false);

const alertType = computed(() => {
  if (s.confirmation?.status === "confirmed") return "success";
  return s.confirmation?.status === "rejected" ? "error" : "warning";
});

// Los campos se rellenan con el AWB vigente al cargar la expedición o al cambiar el estado.
watch(
  () => [s.shipmentId, s.confirmation?.status, s.confirmation?.reference],
  () => {
    awb.value = s.confirmation?.reference ?? "";
  },
  { immediate: true },
);
watch(
  () => s.shipmentId,
  () => {
    clientMessage.value = "";
    note.value = "";
    confirmingReject.value = false;
  },
);

async function send(
  decision: ManualConfirmationDecision["decision"],
): Promise<void> {
  const ok = await s.resolve(decision, {
    awb: awb.value.trim(),
    client_message: clientMessage.value.trim(),
    note: note.value.trim(),
  });
  if (ok) confirmingReject.value = false;
}
</script>
