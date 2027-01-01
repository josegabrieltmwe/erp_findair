<template>
  <!--
    Leg express de un cargo (recogida/entrega/handler) alineada BAJO su dirección
    en la card Direcciones. Si existe → chip "Abrir #id" (abre el detalle de la
    expedición en NUEVA pestaña). Si no → botón "+ Crear express de …" (confirmación → POST →
    abre la nueva en pestaña nueva).
  -->
  <div class="leg-express">
    <button
      v-if="legId > 0"
      type="button"
      class="leg-express__open"
      :title="t('cargo.linked.open_express', { id: legId })"
      @click="openInNewTab(legId)"
    >
      <v-icon icon="mdi-truck-fast-outline" size="14" />
      <span>{{ t(openLabelKey, { id: legId }) }}</span>
      <v-icon icon="mdi-open-in-new" size="12" class="leg-express__ext" />
    </button>

    <button
      v-else
      type="button"
      class="leg-express__create"
      :disabled="creating || !!airportMissingKey"
      :title="airportMissingKey ? (t(airportMissingKey) as string) : undefined"
      @click="createLeg"
    >
      <v-icon
        :icon="creating ? 'mdi-loading mdi-spin' : 'mdi-truck-plus-outline'"
        size="14"
      />
      <span>{{ t(createLabelKey) }}</span>
    </button>
    <TerminalAddressDialog
      v-model="terminalPrompt.show.value"
      :info="terminalPrompt.info.value"
      @resolved="terminalPrompt.onResolved"
      @skip="terminalPrompt.onSkip"
    />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from "vue-i18n";
import TerminalAddressDialog from "@cargo/components/cargo/TerminalAddressDialog.vue";
import { useCargoLegCreate } from "@cargo/composables/useCargoLegCreate";
import { detailHref } from "@shared/platform/navTargets";

const props = defineProps<{ role: "pickup" | "delivery" | "handler" }>();

const { t } = useI18n();
const {
  legId,
  creating,
  airportMissingKey,
  openLabelKey,
  createLabelKey,
  terminalPrompt,
  create,
} = useCargoLegCreate(props.role);

/** Abre el detalle de la expedición express en una NUEVA pestaña. */
function openInNewTab(id: number): void {
  window.open(detailHref("shipment", id), "_blank", "noopener");
}

/** Crea la express y abre la nueva en pestaña nueva. */
async function createLeg(): Promise<void> {
  const id = await create();
  if (id > 0) openInNewTab(id);
}
</script>

<style scoped>
.leg-express {
  margin-top: 4px;
}
.leg-express__open,
.leg-express__create {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 9px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  border: 1px solid transparent;
  transition:
    background-color 0.14s ease,
    border-color 0.14s ease;
}
.leg-express__open {
  background: rgba(var(--v-theme-primary), 0.1);
  color: rgb(var(--v-theme-primary));
}
.leg-express__open:hover {
  background: rgba(var(--v-theme-primary), 0.18);
}
.leg-express__ext {
  opacity: 0.6;
}
.leg-express__create {
  background: transparent;
  color: rgb(var(--v-theme-on-surface-variant));
  border-color: rgba(
    var(--v-border-color),
    calc(var(--v-border-opacity) * 0.8)
  );
}
.leg-express__create:hover {
  background: rgba(var(--v-theme-on-surface), 0.05);
}
.leg-express__create:disabled {
  opacity: 0.6;
  cursor: default;
}
</style>
