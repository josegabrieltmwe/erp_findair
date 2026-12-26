<template>
  <!-- Etiqueta roja «SR» (cliente autoregistrado). El icono avisa de que a su ficha le faltan datos para facturar. -->
  <v-tooltip v-if="mark" location="top" max-width="320">
    <template #activator="{ props: tip }">
      <span v-bind="tip" class="sr-badge" data-testid="sr-badge">
        <v-chip color="error" variant="flat" size="x-small" label class="font-weight-bold">SR</v-chip>
        <v-icon
          v-if="missing"
          icon="mdi-card-account-details-outline"
          color="orange-darken-2"
          size="16"
          role="img"
          :aria-label="missing"
          data-testid="sr-badge-billing"
        />
      </span>
    </template>
    <div class="font-weight-medium">{{ t("sr_badge.title") }}</div>
    <div v-if="since">{{ t("sr_badge.since", { date: since }) }}</div>
    <div v-if="missing" data-testid="sr-badge-missing">{{ missing }}</div>
  </v-tooltip>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import type { SelfRegistrationMark } from "./selfRegistered";

const props = defineProps<{ mark?: SelfRegistrationMark | null }>();
const { t, locale } = useI18n();

const since = computed(() => {
  const d = new Date((props.mark?.since ?? "").replace(" ", "T"));
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString(locale.value);
});

const missing = computed(() => {
  const codes = props.mark?.billing_missing ?? [];
  if (!codes.length) return "";
  const fields = codes.map((c) => t(`self_registration.billing.codes.${c}`)).join(", ");
  return t("sr_badge.billing_missing", { fields });
});
</script>

<style scoped>
.sr-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-right: 6px;
  vertical-align: middle;
  cursor: help;
}
</style>
