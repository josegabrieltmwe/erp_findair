<template>
  <!-- Oferta al cliente a la vista (solo personal y partners). Las acciones son las del menú de cotización. -->
  <v-card v-if="visible" border rounded="lg" data-testid="cargo-offer-card">
    <v-card-title
      class="d-flex align-center flex-wrap ga-1 text-subtitle-2 px-4 py-2"
    >
      <v-icon icon="mdi-tag-outline" size="18" class="me-2" />
      {{ t("cargo.offer_card.title") }}
      <v-chip
        v-if="state"
        size="small"
        variant="tonal"
        :color="state.color"
        class="ms-2"
        data-testid="cargo-offer-state"
        >{{ t(`listing.cargo.offer_state.${state.key}`) }}</v-chip
      >
      <v-spacer />
      <span class="font-weight-bold" data-testid="cargo-offer-price">{{
        price
      }}</span>
      <div class="d-flex flex-wrap ga-2 ms-3">
        <v-btn
          size="x-small"
          color="primary"
          prepend-icon="mdi-email-arrow-right-outline"
          data-testid="cargo-offer-send"
          @click="ui.openCotizacionModal('client')"
          >{{ t("cargo.offer_card.send") }}</v-btn
        >
        <v-btn
          size="x-small"
          variant="tonal"
          color="success"
          prepend-icon="mdi-check"
          :disabled="offerta === 'A' || saving"
          data-testid="cargo-offer-accept"
          @click="pending = 'A'"
          >{{ t("cargo.offer_card.accept") }}</v-btn
        >
        <v-btn
          size="x-small"
          variant="tonal"
          color="error"
          prepend-icon="mdi-close"
          :disabled="offerta === 'R' || saving"
          data-testid="cargo-offer-reject"
          @click="pending = 'R'"
          >{{ t("cargo.offer_card.reject") }}</v-btn
        >
      </div>
    </v-card-title>
    <v-card-text v-if="rateMissing" class="px-4 pb-3 pt-0">
      <v-alert
        v-if="rateMissing"
        type="warning"
        variant="tonal"
        density="compact"
        class="mb-3"
        data-testid="cargo-offer-rate-warning"
        >{{ t("cargo.offer_card.rate_warning") }}</v-alert
      >
    </v-card-text>

    <v-dialog
      :model-value="pending !== null"
      max-width="420"
      @update:model-value="pending = null"
    >
      <v-card>
        <v-card-text>{{
          t(
            pending === "R"
              ? "cargo.offer_card.confirm_reject"
              : "cargo.offer_card.confirm_accept",
            { price },
          )
        }}</v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="pending = null">{{
            t("common.cancel")
          }}</v-btn>
          <v-btn
            :color="pending === 'R' ? 'error' : 'success'"
            :loading="saving"
            data-testid="cargo-offer-confirm"
            @click="save"
            >{{
              t(
                pending === "R"
                  ? "cargo.offer_card.reject"
                  : "cargo.offer_card.accept",
              )
            }}</v-btn
          >
        </v-card-actions>
      </v-card>
    </v-dialog>
  </v-card>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import { storeToRefs } from "pinia";
import { formatAmountWithEquivalent } from "@shared/utils/format";
import { offerState } from "@cargo/listing/offerState";
import { useCargoStore } from "@cargo/stores/cargo.store";
import { useCargoFlightManagerStore } from "@cargo/stores/cargo_flight_manager.store";
import { useToastStore } from "@cargo/stores/toast.store";
import { useUiStore } from "@cargo/stores/ui.store";
import { clientOfferService } from "@cargo/services/client_offer.service";

const { t, locale } = useI18n();
const store = useCargoStore();
const flight = useCargoFlightManagerStore();
const toasts = useToastStore();
const ui = useUiStore();
const { id, cargo } = storeToRefs(store);

// El API no manda el coste previsto a un cliente final: sin él, quien mira no es personal ni partner.
const visible = computed(() => cargo.value?.costo_volo_previsto !== undefined);
const offerta = computed(() => String(cargo.value?.offerta ?? "N"));
const state = computed(() =>
  offerState({
    stato: offerta.value,
    gestione: String(cargo.value?.gestione ?? "N"),
  }),
);
const price = computed(() => {
  const c = cargo.value;
  const total = [
    c?.carico_export,
    c?.carico_import,
    c?.carico_volo,
    c?.carico_extra,
  ].reduce<number>((sum, v) => sum + (Number(v) || 0), 0);
  if (!total) return "—";
  const currency = (c?.id_valuta_cliente as string | undefined) || "EUR";
  // Hay un botón de aceptar: el importe real siempre se ve y la equivalencia (moneda de visualización) va al lado.
  return formatAmountWithEquivalent(total, currency, locale.value);
});
const rateMissing = computed(() => flight.renderState === "error");

const pending = ref<"A" | "R" | null>(null);
const saving = ref(false);

async function save(): Promise<void> {
  const decision = pending.value;
  const cargoId = Number(id.value);
  if (!decision || !cargoId) return;
  saving.value = true;
  try {
    const r = await clientOfferService.setStatus(cargoId, decision);
    if (!r.success) {
      toasts.push("error", r.error ?? t("cargo.offer_card.save_failed"));
      return;
    }
    toasts.push("success", t("cargo.toast.offer_saved"));
    await store.load(cargoId);
  } catch {
    toasts.push("error", t("cargo.offer_card.save_failed"));
  } finally {
    saving.value = false;
    pending.value = null;
  }
}
</script>
