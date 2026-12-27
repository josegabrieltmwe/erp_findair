<template>
  <div v-if="s.pieces.length">
    <p class="text-caption mb-2">{{ t("shipment.cards.piece_refs.hint") }}</p>

    <v-text-field
      v-for="p in s.pieces"
      :key="p.n_collo"
      v-model="refs[p.n_collo]"
      :label="t('shipment.cards.piece_refs.piece', { n: p.n_collo })"
      :placeholder="
        t('shipment.cards.piece_refs.placeholder', { code: p.segnacollo })
      "
      density="compact"
      variant="outlined"
      maxlength="40"
      hide-details="auto"
      class="mb-2"
      :error="invalid(refs[p.n_collo])"
    />

    <div class="d-flex justify-end align-center ga-2">
      <span v-if="dirty && !saved" class="text-caption text-warning">
        {{ t("shipment.cards.piece_refs.unsaved") }}
      </span>
      <v-btn
        size="small"
        variant="flat"
        color="primary"
        :loading="s.saving === 'piece_refs'"
        :disabled="s.saving !== null || !dirty || hasInvalid"
        @click="save"
      >
        {{ t("shipment.cards.piece_refs.save") }}
      </v-btn>
    </div>

    <v-alert
      v-if="saved"
      type="success"
      variant="tonal"
      density="compact"
      class="mt-2"
    >
      {{ t("shipment.cards.piece_refs.saved") }}
    </v-alert>
    <v-alert
      v-if="s.pieceErrorKey"
      type="error"
      variant="tonal"
      density="compact"
      class="mt-2"
    >
      {{ t(`shipment.cards.piece_refs.${s.pieceErrorKey}`) }}
    </v-alert>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useManualConfirmationStore } from "@shipment/stores/manual_confirmation.store";

const { t } = useI18n();
const s = useManualConfirmationStore();

/** Igual que el API (Agora_Piece_Reference_Service::REF_PATTERN). */
const REF_PATTERN = /^[A-Za-z0-9._/-]{1,40}$/;

const refs = reactive<Record<number, string>>({});
const saved = ref(false);

function invalid(value: string | undefined): boolean {
  const v = (value ?? "").trim();
  return v !== "" && !REF_PATTERN.test(v);
}

const hasInvalid = computed(() =>
  s.pieces.some((p) => invalid(refs[p.n_collo])),
);
const dirty = computed(() =>
  s.pieces.some((p) => (refs[p.n_collo] ?? "").trim() !== p.ref),
);

// Los campos se rellenan al cargar la expedición o tras guardar (el API devuelve la lista vigente).
watch(
  () => s.pieces,
  (list) => {
    for (const key of Object.keys(refs)) delete refs[Number(key)];
    for (const p of list) refs[p.n_collo] = p.ref;
  },
  { immediate: true },
);
watch(
  () => s.shipmentId,
  () => {
    saved.value = false;
  },
);
watch(dirty, (d) => {
  if (d) saved.value = false;
});

async function save(): Promise<void> {
  saved.value = false;
  const payload: Record<number, string> = {};
  for (const p of s.pieces) payload[p.n_collo] = (refs[p.n_collo] ?? "").trim();
  saved.value = await s.savePieceRefs(payload);
}
</script>
