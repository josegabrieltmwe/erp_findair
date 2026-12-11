<template>
  <AppDialog
    :open="modelValue"
    :title="t('cargo.terminaddr.title', { sigla: info?.sigla ?? '' })"
    icon="mdi-map-marker-alert"
    icon-color="warning"
    size="confirm"
    @close="close"
  >
    <p class="mb-3">
      {{
        t(
          info?.side === "origin"
            ? "cargo.terminaddr.intro_origin"
            : "cargo.terminaddr.intro_destination",
          { sigla: info?.sigla ?? "" },
        )
      }}
    </p>

    <v-alert
      v-if="info && !info.exists"
      type="error"
      variant="tonal"
      density="compact"
    >
      {{ t("cargo.terminaddr.not_found", { sigla: info.sigla }) }}
    </v-alert>

    <template v-else>
      <div v-if="loading" class="d-flex align-center py-3">
        <v-progress-circular
          indeterminate
          color="primary"
          size="20"
          width="2"
        />
        <span class="text-caption text-medium-emphasis ms-3">
          {{ t("cargo.terminaddr.searching") }}
        </span>
      </div>

      <v-alert
        v-else-if="errorKey"
        type="warning"
        variant="tonal"
        density="compact"
        class="mb-2"
      >
        {{ t(errorKey) }}
      </v-alert>

      <template v-if="form && !loading">
        <v-alert type="warning" variant="tonal" density="compact" class="mb-3">
          {{
            t("cargo.terminaddr.unverified", {
              confidence: confidencePct,
            })
          }}
          <div v-if="notes" class="text-caption mt-1">{{ notes }}</div>
        </v-alert>
        <div class="ta-grid">
          <v-text-field
            v-for="f in FIELDS"
            :key="f"
            v-model="form[f]"
            :label="t(`cargo.terminaddr.f_${f}`)"
            :class="{ 'ta-wide': f === 'nome' || f === 'address' }"
            density="compact"
            variant="outlined"
            hide-details="auto"
            :disabled="saving"
          />
        </div>
      </template>
    </template>

    <template #actions>
      <v-btn variant="text" :disabled="saving" @click="close">
        {{ t("common.cancel") }}
      </v-btn>
      <v-spacer />
      <v-btn variant="text" :disabled="saving || loading" @click="emit('skip')">
        {{ t("cargo.terminaddr.skip") }}
      </v-btn>
      <v-btn
        v-if="form"
        color="primary"
        variant="flat"
        prepend-icon="mdi-check"
        :loading="saving"
        :disabled="!canAccept"
        @click="accept"
      >
        {{ t("cargo.terminaddr.accept") }}
      </v-btn>
      <v-btn
        v-else-if="info?.exists && info.can_suggest"
        color="primary"
        variant="flat"
        prepend-icon="mdi-creation"
        :loading="loading"
        @click="suggest"
      >
        {{ t("cargo.terminaddr.suggest") }}
      </v-btn>
    </template>
  </AppDialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import AppDialog from "@shared/ui/AppDialog.vue";
import type { TerminalAddressMissing } from "@cargo/services/linked_express.service";
import {
  terminalAddressService,
  type TerminalAddressFields,
} from "@cargo/services/terminal_address.service";

/**
 * El terminal del cargo no tiene dirección de entrega. La persona puede pedir a la IA una PROPUESTA (no verificada),
 * corregirla y aceptarla —se guarda en la BD y no se vuelve a pedir— o seguir sin dirección.
 */
const props = defineProps<{
  modelValue: boolean;
  info: TerminalAddressMissing | null;
}>();
const emit = defineEmits<{
  (e: "update:modelValue", v: boolean): void;
  /** Dirección guardada: reintentar la operación. */
  (e: "resolved"): void;
  /** Seguir sin dirección. */
  (e: "skip"): void;
}>();

const { t } = useI18n();
const FIELDS = [
  "nome",
  "address",
  "cap",
  "citta",
  "prov",
  "iso_paese",
  "tel",
] as const;

const loading = ref(false);
const saving = ref(false);
const errorKey = ref("");
const form = ref<TerminalAddressFields | null>(null);
const confidence = ref(0);
const notes = ref("");

const confidencePct = computed(() => Math.round(confidence.value * 100));
const canAccept = computed(
  () =>
    !!form.value &&
    form.value.address.trim() !== "" &&
    form.value.citta.trim() !== "",
);

watch(
  () => props.modelValue,
  (open) => {
    if (open) {
      form.value = null;
      errorKey.value = "";
      notes.value = "";
    }
  },
);

function close(): void {
  if (!saving.value) emit("update:modelValue", false);
}

/** Clave i18n según el fallo del API (código o estado HTTP; sin `instanceof`). */
function errorToKey(err: unknown): string {
  const e = err as { status?: number; errorCode?: string } | null;
  switch (e?.errorCode) {
    case "NO_RELIABLE_SUGGESTION":
    case "COUNTRY_MISMATCH":
    case "INVALID_ADDRESS":
      return "cargo.terminaddr.err_no_suggestion";
    case "AI_NOT_CONFIGURED":
      return "cargo.terminaddr.err_ai_off";
    case "ADDRESS_ALREADY_EXISTS":
      return "cargo.terminaddr.err_exists";
  }
  if (e?.status === 403) return "cargo.terminaddr.err_forbidden";
  return "cargo.terminaddr.err_generic";
}

async function suggest(): Promise<void> {
  if (!props.info || loading.value) return;
  loading.value = true;
  errorKey.value = "";
  try {
    const r = await terminalAddressService.suggest(props.info.sigla);
    form.value = { ...r.suggestion };
    confidence.value = r.confidence;
    notes.value = r.notes ?? "";
  } catch (err) {
    errorKey.value = errorToKey(err);
    // Ya había una dirección guardada por otra persona: basta con reintentar.
    if (
      (err as { errorCode?: string })?.errorCode === "ADDRESS_ALREADY_EXISTS"
    ) {
      emit("resolved");
    }
  } finally {
    loading.value = false;
  }
}

async function accept(): Promise<void> {
  if (!props.info || !form.value || saving.value) return;
  saving.value = true;
  errorKey.value = "";
  try {
    await terminalAddressService.accept(props.info.sigla, form.value);
    emit("resolved");
  } catch (err) {
    errorKey.value = errorToKey(err);
  } finally {
    saving.value = false;
  }
}
</script>

<style scoped>
.ta-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}
.ta-wide {
  grid-column: 1 / -1;
}
</style>
