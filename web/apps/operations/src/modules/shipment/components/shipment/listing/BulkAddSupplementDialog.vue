<template>
  <AppDialog
    :open="modelValue"
    :title="t('listing.bulk.add_supplement_dialog_title')"
    icon="mdi-tag-plus-outline"
    size="sm"
    @close="emit('update:modelValue', false)"
  >
    <p class="text-caption text-medium-emphasis mb-3">
      {{ t("listing.bulk.add_supplement_dialog_sub", { count }) }}
    </p>

    <v-autocomplete
      v-model="supplementId"
      :items="catalogItems"
      :label="t('listing.bulk.add_supplement_pick')"
      :loading="store.loading"
      item-title="title"
      item-value="id"
      density="compact"
      variant="outlined"
      autofocus
    />

    <v-radio-group
      v-model="delta"
      :label="t('listing.bulk.add_supplement_axis')"
      density="compact"
      inline
      hide-details="auto"
      class="mt-1"
    >
      <v-radio
        :label="t('listing.bulk.add_supplement_axis_client')"
        value="N"
      />
      <v-radio
        :label="t('listing.bulk.add_supplement_axis_supplier')"
        value="S"
      />
    </v-radio-group>

    <v-checkbox
      v-model="useFixedPrice"
      :label="t('listing.bulk.add_supplement_fixed_price_toggle')"
      density="compact"
      hide-details="auto"
      class="mt-1"
    />
    <v-text-field
      v-if="useFixedPrice"
      v-model.number="fixedPrice"
      :label="
        delta === 'S'
          ? t('listing.bulk.add_supplement_fixed_price_supplier')
          : t('listing.bulk.add_supplement_fixed_price_client')
      "
      type="number"
      step="0.01"
      density="compact"
      variant="outlined"
      :hint="t('listing.bulk.add_supplement_fixed_price_hint')"
      persistent-hint
      class="mt-2"
    />

    <template #actions>
      <v-spacer />
      <v-btn variant="text" @click="emit('update:modelValue', false)">{{
        t("common.cancel")
      }}</v-btn>
      <v-btn
        variant="flat"
        color="primary"
        :disabled="!supplementId"
        @click="submit"
      >
        {{ t("common.next") }}
      </v-btn>
    </template>
  </AppDialog>
</template>

<script setup lang="ts">
/**
 * Paso 1 (elegir qué y a quién): recoge el suplemento + eje + importe
 * opcional antes de que useBulkRun muestre su propia confirmación con el
 * recuento de expediciones. No llama al API — solo emite `pick`.
 */
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import AppDialog from "@shared/ui/AppDialog.vue";
import { useSupplementsStore } from "@shipment/stores/supplements.store";

const props = defineProps<{
  modelValue: boolean;
  count: number;
}>();

const emit = defineEmits<{
  "update:modelValue": [value: boolean];
  pick: [
    payload: {
      supplementId: number;
      delta: "N" | "S";
      fixPrice?: number;
    },
  ];
}>();

const { t, locale } = useI18n();
const store = useSupplementsStore();

const supplementId = ref<number | null>(null);
const delta = ref<"N" | "S">("N");
const useFixedPrice = ref(false);
const fixedPrice = ref<number | null>(null);

watch(
  () => props.modelValue,
  (open) => {
    if (open) void store.ensureLoaded();
  },
);

// El picker individual ya usa nome/nome_EN según el idioma de la interfaz
// (ver ShipmentSupplementsBox) — mismo criterio aquí.
const catalogItems = computed(() =>
  store.catalog
    .map((s) => ({
      id: Number(s.id),
      title: locale.value === "en" && s.nome_EN ? s.nome_EN : s.nome,
    }))
    .sort((a, b) => a.title.localeCompare(b.title)),
);

function submit(): void {
  if (!supplementId.value) return;
  emit("pick", {
    supplementId: supplementId.value,
    delta: delta.value,
    fixPrice:
      useFixedPrice.value && fixedPrice.value != null
        ? fixedPrice.value
        : undefined,
  });
}
</script>
