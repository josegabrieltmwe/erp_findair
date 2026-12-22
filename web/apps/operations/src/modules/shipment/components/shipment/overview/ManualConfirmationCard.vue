<template>
  <!-- Solo para expediciones con un proveedor que cotiza pero no reserva. -->
  <section v-if="confirmation" class="card-tmwe">
    <CardHeader
      icon="mdi-clipboard-check-outline"
      :title="t('shipment.cards.manual_confirmation.title')"
    />
    <v-alert :type="alertType" variant="tonal" density="compact" class="mb-2">
      {{
        t(`shipment.cards.manual_confirmation.status_${confirmation.status}`)
      }}
    </v-alert>

    <InfoRow
      v-if="confirmation.reference"
      icon="mdi-pound"
      :title="t('shipment.cards.manual_confirmation.reference')"
      :value="confirmation.reference"
    />
    <v-alert
      v-if="confirmation.cancelled === false"
      type="error"
      variant="tonal"
      density="compact"
      class="mb-2"
    >
      {{ t("shipment.cards.manual_confirmation.not_cancelled") }}
    </v-alert>
    <InfoRow
      v-if="confirmation.client_message"
      icon="mdi-message-text-outline"
      :title="t('shipment.cards.manual_confirmation.client_message')"
      :value="confirmation.client_message"
    />
    <InfoRow
      v-if="confirmation.refunded"
      icon="mdi-cash-refund"
      :title="t('shipment.cards.manual_confirmation.refunded')"
      :value="confirmation.refunded"
    />
    <InfoRow
      v-if="confirmation.note"
      icon="mdi-note-text-outline"
      :title="t('shipment.cards.manual_confirmation.note')"
      :value="confirmation.note"
    />

    <template v-if="canResolve || canChangeAwb">
      <v-text-field
        v-model="awb"
        :label="t('shipment.cards.manual_confirmation.awb')"
        :hint="t('shipment.cards.manual_confirmation.awb_hint')"
        persistent-hint
        density="compact"
        variant="outlined"
        maxlength="30"
        class="mb-2"
      />
    </template>

    <div v-if="canChangeAwb" class="d-flex justify-end">
      <v-btn
        size="small"
        variant="text"
        color="primary"
        :loading="saving === 'change_awb'"
        :disabled="!awb.trim() || saving !== null"
        @click="send('change_awb')"
      >
        {{ t("shipment.cards.manual_confirmation.change_awb") }}
      </v-btn>
    </div>

    <template v-if="canResolve">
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
        <div v-if="refund">
          {{
            t("shipment.cards.manual_confirmation.reject_refund", {
              amount: refund,
            })
          }}
        </div>
      </v-alert>

      <div class="d-flex justify-end ga-2">
        <template v-if="confirmingReject">
          <v-btn
            size="small"
            variant="text"
            :disabled="saving !== null"
            @click="confirmingReject = false"
          >
            {{ t("shipment.cards.manual_confirmation.back") }}
          </v-btn>
          <v-btn
            size="small"
            variant="flat"
            color="error"
            :loading="saving === 'rejected'"
            :disabled="!clientMessage.trim() || saving !== null"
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
            :disabled="!clientMessage.trim() || saving !== null"
            @click="confirmingReject = true"
          >
            {{ t("shipment.cards.manual_confirmation.reject") }}
          </v-btn>
          <v-btn
            size="small"
            variant="flat"
            color="primary"
            :loading="saving === 'confirmed'"
            :disabled="!awb.trim() || saving !== null"
            @click="send('confirmed')"
          >
            {{ t("shipment.cards.manual_confirmation.confirm") }}
          </v-btn>
        </template>
      </div>
    </template>

    <v-alert
      v-if="errorKey"
      type="error"
      variant="tonal"
      density="compact"
      class="mt-2"
    >
      {{ t(`shipment.cards.manual_confirmation.${errorKey}`) }}
    </v-alert>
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
  type ManualConfirmation,
  type ManualConfirmationDecision,
  type ManualConfirmationResponse,
} from "@shipment/services/manual_confirmation.service";

const { t } = useI18n();
const store = useShipmentStore();

const confirmation = ref<ManualConfirmation | null>(null);
const canResolve = ref(false);
const canChangeAwb = ref(false);
const refund = ref<string | null>(null);
const awb = ref("");
const clientMessage = ref("");
const note = ref("");
const confirmingReject = ref(false);
const saving = ref<ManualConfirmationDecision["decision"] | null>(null);
const errorKey = ref<string | null>(null);

const ERROR_KEYS: Record<string, string> = {
  AWB_INVALID: "error_awb",
  REFUND_FAILED: "error_refund",
};

function apply(data: NonNullable<ManualConfirmationResponse["data"]>): void {
  confirmation.value = data.confirmation;
  canResolve.value = data.can_resolve;
  canChangeAwb.value = data.can_change_awb ?? false;
  refund.value = data.refund ?? null;
  awb.value = data.confirmation?.reference ?? "";
}

const alertType = computed(() => {
  if (confirmation.value?.status === "confirmed") return "success";
  return confirmation.value?.status === "rejected" ? "error" : "warning";
});

async function load(id: number): Promise<void> {
  confirmation.value = null;
  canResolve.value = false;
  canChangeAwb.value = false;
  refund.value = null;
  awb.value = "";
  clientMessage.value = "";
  note.value = "";
  confirmingReject.value = false;
  errorKey.value = null;
  if (!id) return;
  try {
    const res = await manualConfirmationService.get(id);
    // Otra expedición pudo abrirse mientras llegaba la respuesta.
    if (Number(store.id) !== id || !res.data) return;
    apply(res.data);
  } catch {
    // Sin el estado la tarjeta no se muestra; la ficha sigue funcionando.
  }
}

async function send(
  decision: ManualConfirmationDecision["decision"],
): Promise<void> {
  const id = Number(store.id);
  if (!id) return;
  saving.value = decision;
  errorKey.value = null;
  try {
    const res = await manualConfirmationService.resolve(id, {
      decision,
      awb: awb.value.trim(),
      client_message: clientMessage.value.trim(),
      note: note.value.trim(),
    });
    if (res.success && res.data) {
      apply(res.data);
      confirmingReject.value = false;
    } else {
      const code = (res as { error_code?: string }).error_code ?? "";
      errorKey.value = ERROR_KEYS[code] ?? "error";
    }
  } catch (e) {
    const code = (e as { errorCode?: string }).errorCode ?? "";
    errorKey.value = ERROR_KEYS[code] ?? "error";
  } finally {
    saving.value = null;
  }
}

watch(
  () => Number(store.id),
  (id) => void load(id),
  { immediate: true },
);
</script>
