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
    <InfoRow
      v-if="confirmation.note"
      icon="mdi-note-text-outline"
      :title="t('shipment.cards.manual_confirmation.note')"
      :value="confirmation.note"
    />

    <template v-if="canResolve">
      <v-text-field
        v-model="reference"
        :label="t('shipment.cards.manual_confirmation.reference')"
        density="compact"
        variant="outlined"
        maxlength="100"
        hide-details="auto"
        class="mb-2"
      />
      <v-text-field
        v-model="note"
        :label="t('shipment.cards.manual_confirmation.note')"
        :hint="t('shipment.cards.manual_confirmation.hint')"
        persistent-hint
        density="compact"
        variant="outlined"
        maxlength="500"
        class="mb-2"
      />
      <div class="d-flex justify-end ga-2">
        <v-btn
          size="small"
          variant="text"
          color="error"
          :loading="saving === 'rejected'"
          :disabled="!note.trim() || saving !== null"
          @click="resolve('rejected')"
        >
          {{ t("shipment.cards.manual_confirmation.reject") }}
        </v-btn>
        <v-btn
          size="small"
          variant="flat"
          color="primary"
          :loading="saving === 'confirmed'"
          :disabled="!reference.trim() || saving !== null"
          @click="resolve('confirmed')"
        >
          {{ t("shipment.cards.manual_confirmation.confirm") }}
        </v-btn>
      </div>
    </template>

    <v-alert
      v-if="failed"
      type="error"
      variant="tonal"
      density="compact"
      class="mt-2"
    >
      {{ t("shipment.cards.manual_confirmation.error") }}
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
} from "@shipment/services/manual_confirmation.service";

const { t } = useI18n();
const store = useShipmentStore();

const confirmation = ref<ManualConfirmation | null>(null);
const canResolve = ref(false);
const reference = ref("");
const note = ref("");
const saving = ref<"confirmed" | "rejected" | null>(null);
const failed = ref(false);

const alertType = computed(() => {
  if (confirmation.value?.status === "confirmed") return "success";
  return confirmation.value?.status === "rejected" ? "error" : "warning";
});

async function load(id: number): Promise<void> {
  confirmation.value = null;
  canResolve.value = false;
  reference.value = "";
  note.value = "";
  failed.value = false;
  if (!id) return;
  try {
    const res = await manualConfirmationService.get(id);
    // Otra expedición pudo abrirse mientras llegaba la respuesta.
    if (Number(store.id) !== id) return;
    confirmation.value = res.data?.confirmation ?? null;
    canResolve.value = res.data?.can_resolve ?? false;
  } catch {
    // Sin el estado la tarjeta no se muestra; la ficha sigue funcionando.
  }
}

async function resolve(decision: "confirmed" | "rejected"): Promise<void> {
  const id = Number(store.id);
  if (!id) return;
  saving.value = decision;
  failed.value = false;
  try {
    const res = await manualConfirmationService.resolve(
      id,
      decision,
      reference.value.trim(),
      note.value.trim(),
    );
    if (res.success && res.data) {
      confirmation.value = res.data.confirmation;
      canResolve.value = res.data.can_resolve;
    } else {
      failed.value = true;
    }
  } catch {
    failed.value = true;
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
