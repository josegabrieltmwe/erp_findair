<template>
  <section class="card-tmwe">
    <CardHeader
      icon="mdi-transit-connection-variant"
      :title="t('cargo.azioni.sec_eawb')"
    />

    <!-- ── Section: e-AWB transmission + agency notifications ──────────
      FWB sends the Cargo-XML to the aggregator via the RabbitMQ worker and
      shows the latest FMA state (sandbox by default). The customs-agency
      notify is a non-AWB email workflow grouped here as "transmissions". -->
    <InfoRow
      icon="mdi-send-lock-outline"
      :title="t('cargo.azioni.ewb_send')"
      :subtitle="ewbSubtitle"
      clickable
      @click="sendEwb"
    >
      <template #append>
        <v-chip size="x-small" variant="flat" :color="ewbChipColor">
          {{ ewbStateLabel }}
        </v-chip>
      </template>
    </InfoRow>
    <!-- "Notificar agencias de aduanas" retirado: duplicaba el tab "Notificar
         agencias" del modal de Aduanas, accesible desde la card Accesorios. -->
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useCargoStore } from "@cargo/stores/cargo.store";
import {
  cargoActionsService,
  type EwbStatus,
} from "@cargo/services/cargo_actions.service";
import { useToastStore } from "@cargo/stores/toast.store";
import CardHeader from "@cargo/components/shell/CardHeader.vue";
import InfoRow from "@cargo/components/shell/InfoRow.vue";

const { t } = useI18n();
const store = useCargoStore();
const toasts = useToastStore();

const cargoId = computed<number | null>(() => {
  if (!store.id) return null;
  const n = Number(store.id);
  return Number.isFinite(n) ? n : null;
});

// ── e-AWB (FWB) transmission state ─────────────────────────────────────────
const ewbStatus = ref<EwbStatus | null>(null);
const ewbSending = ref(false);

async function loadEwbStatus(): Promise<void> {
  if (!cargoId.value) {
    ewbStatus.value = null;
    return;
  }
  ewbStatus.value = await cargoActionsService.getEwbStatus(
    cargoId.value,
    "FWB",
  );
}

// Load (and refresh when the cargo changes) without blocking the card render.
watch(
  cargoId,
  () => {
    void loadEwbStatus();
  },
  { immediate: true },
);

const ewbStateLabel = computed<string>(() => {
  const s = ewbStatus.value?.state;
  if (ewbSending.value) return t("cargo.azioni.ewb_sending");
  switch (s) {
    case "ack":
      return t("cargo.azioni.ewb_ack");
    case "rejected":
      return t("cargo.azioni.ewb_rejected");
    case "sent":
      return t("cargo.azioni.ewb_sent");
    case "pending":
      return t("cargo.azioni.ewb_pending");
    case "error":
      return t("cargo.azioni.ewb_error");
    case "cancelled":
      return t("cargo.azioni.ewb_cancelled");
    default:
      return t("cargo.azioni.ewb_not_sent");
  }
});

const ewbChipColor = computed<string | undefined>(() => {
  switch (ewbStatus.value?.state) {
    case "ack":
      return "success";
    case "sent":
      return "info";
    case "pending":
      return "warning";
    case "rejected":
    case "error":
      return "error";
    default:
      return undefined;
  }
});

const ewbSubtitle = computed<string>(() => {
  const r = ewbStatus.value;
  if (r?.state === "rejected" && r.fma_code) {
    return t("cargo.azioni.ewb_rejected_code", { code: r.fma_code });
  }
  if (r?.awb) return r.awb;
  return t("cargo.azioni.ewb_subtitle");
});

async function sendEwb(): Promise<void> {
  if (!cargoId.value || ewbSending.value) return;
  // Confirm — transmitting an e-AWB is a real, billable action with the carrier.
  if (!window.confirm(t("cargo.azioni.ewb_confirm"))) return;
  ewbSending.value = true;
  try {
    // use_testing defaults to true (sandbox) in the service.
    const r = await cargoActionsService.sendEwb(cargoId.value, "FWB");
    if (r.success) {
      toasts.push("success", r.message ?? t("cargo.azioni.ewb_sent"));
    } else {
      toasts.push("error", r.error ?? t("cargo.azioni.ewb_error"));
    }
  } finally {
    ewbSending.value = false;
    await loadEwbStatus();
  }
}
</script>

<style scoped lang="scss">
/* Sin línea separadora entre filas individuales (anula el separador global
   .inforow + .inforow de mockup2). Los separadores de SECCIÓN (.cardh-sub--spaced)
   se conservan a propósito: agrupan bloques, no filas. */
:deep(.inforow + .inforow) {
  border-top: 0;
}
</style>
