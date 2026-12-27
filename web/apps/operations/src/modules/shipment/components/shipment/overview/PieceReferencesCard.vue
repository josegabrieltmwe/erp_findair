<template>
  <!-- Solo personal, y solo para proveedores de confirmación manual (Agora): referencia de cada bulto en la etiqueta. -->
  <section v-if="pieces.length" class="card-tmwe">
    <CardHeader
      icon="mdi-barcode"
      :title="t('shipment.cards.piece_refs.title')"
    />
    <p class="text-caption mb-2">{{ t("shipment.cards.piece_refs.hint") }}</p>

    <v-text-field
      v-for="p in pieces"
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

    <div class="d-flex justify-end">
      <v-btn
        size="small"
        variant="flat"
        color="primary"
        :loading="saving"
        :disabled="saving || !dirty || hasInvalid"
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
      v-if="errorKey"
      type="error"
      variant="tonal"
      density="compact"
      class="mt-2"
    >
      {{ t(`shipment.cards.piece_refs.${errorKey}`) }}
    </v-alert>
  </section>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useShipmentStore } from "@shipment/stores/shipment.store";
import CardHeader from "@shipment/components/shell/CardHeader.vue";
import {
  manualConfirmationService,
  type ShipmentPiece,
} from "@shipment/services/manual_confirmation.service";

const { t } = useI18n();
const store = useShipmentStore();

/** Igual que el API (Agora_Piece_Reference_Service::REF_PATTERN). */
const REF_PATTERN = /^[A-Za-z0-9._/-]{1,40}$/;

const pieces = ref<ShipmentPiece[]>([]);
const refs = reactive<Record<number, string>>({});
const saving = ref(false);
const saved = ref(false);
const errorKey = ref<string | null>(null);

const ERROR_KEYS: Record<string, string> = {
  REF_INVALID: "error_invalid",
  REF_DUPLICATED: "error_duplicated",
  REF_EQUALS_AWB: "error_equals_awb",
};

function invalid(value: string | undefined): boolean {
  const v = (value ?? "").trim();
  return v !== "" && !REF_PATTERN.test(v);
}

const hasInvalid = computed(() =>
  pieces.value.some((p) => invalid(refs[p.n_collo])),
);
const dirty = computed(() =>
  pieces.value.some((p) => (refs[p.n_collo] ?? "").trim() !== p.ref),
);

function apply(list: ShipmentPiece[]): void {
  pieces.value = list;
  for (const key of Object.keys(refs)) delete refs[Number(key)];
  for (const p of list) refs[p.n_collo] = p.ref;
}

async function load(id: number): Promise<void> {
  pieces.value = [];
  saved.value = false;
  errorKey.value = null;
  if (!id) return;
  try {
    const res = await manualConfirmationService.get(id);
    // Otra expedición pudo abrirse mientras llegaba la respuesta.
    if (Number(store.id) !== id || !res.data?.pieces) return;
    apply(res.data.pieces);
  } catch {
    // Sin la lista la tarjeta no se muestra; la ficha sigue funcionando.
  }
}

async function save(): Promise<void> {
  const id = Number(store.id);
  if (!id) return;
  saving.value = true;
  saved.value = false;
  errorKey.value = null;
  try {
    const payload: Record<number, string> = {};
    for (const p of pieces.value)
      payload[p.n_collo] = (refs[p.n_collo] ?? "").trim();
    const res = await manualConfirmationService.savePieceRefs(id, payload);
    if (res.success && res.data) {
      apply(res.data.pieces);
      saved.value = true;
    } else {
      const code = (res as { error_code?: string }).error_code ?? "";
      errorKey.value = ERROR_KEYS[code] ?? "error";
    }
  } catch (e) {
    const code = (e as { errorCode?: string }).errorCode ?? "";
    errorKey.value = ERROR_KEYS[code] ?? "error";
  } finally {
    saving.value = false;
  }
}

watch(
  () => Number(store.id),
  (id) => void load(id),
  { immediate: true },
);
</script>
