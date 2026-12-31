<template>
  <v-menu location="bottom start">
    <template #activator="{ props: act }">
      <span v-bind="act" class="csm" data-testid="cargo-status-menu">
        <CargoMiniStatusBar />
        <v-icon icon="mdi-menu-down" size="16" />
      </span>
    </template>
    <v-list density="compact" min-width="220">
      <v-list-subheader data-testid="cargo-gestione">
        {{ t("platform.ops.cargo_step.management") }}: {{ gestioneLabel }}
      </v-list-subheader>
      <v-list-item
        v-for="key in statusActions"
        :key="key"
        :title="label(key)"
        @click="run(key)"
      />
      <v-divider v-if="statusActions.length" />
      <v-list-item
        prepend-icon="mdi-history"
        :title="t('platform.ops.cargo_step.history')"
        @click="ui.openModal('stato')"
      />
    </v-list>
  </v-menu>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { storeToRefs } from "pinia";
import { useI18n } from "vue-i18n";
import { useCargoStore } from "@cargo/stores/cargo.store";
import { useUiStore } from "@cargo/stores/ui.store";
import CargoMiniStatusBar from "@cargo/components/shell/CargoMiniStatusBar.vue";
import { useCargoNextStep } from "@cargo/composables/useCargoNextStep";

/** Estado del cargo como desplegable: las acciones de estado disponibles y el historial. */
const { t } = useI18n();
const ui = useUiStore();
const { statusActions, label, run } = useCargoNextStep();
const { cargo } = storeToRefs(useCargoStore());
/** Estado de gestión de la oferta (por cotizar · cotizando · enviada). */
const gestioneLabel = computed<string>(() => {
  const g = String(cargo.value?.gestione ?? "N");
  const key = g === "O" ? "sent" : g === "F" ? "quoting" : "to_quote";
  return t(`enums.gestione.${key}`);
});
</script>

<style scoped>
.csm {
  display: inline-flex;
  align-items: center;
  cursor: pointer;
}
</style>
