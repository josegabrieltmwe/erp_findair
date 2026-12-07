<template>
  <!--
    Enlace de una courier a su cargo (recogida, entrega o handler). `header` va en las barras superiores; `origin` y
    `destination` van bajo la dirección de la terminal, que es donde el tramo conecta con el cargo.
  -->
  <a
    v-if="visible"
    :href="href"
    target="_blank"
    rel="noopener"
    class="cargo-parent"
    :class="`cargo-parent--${placement}`"
    :title="t('shipment.cargo_parent.open', { id: cargoId })"
    :data-testid="`cargo-parent-${placement}`"
  >
    <v-icon icon="mdi-cube-send" size="14" />
    <span>{{ label }}</span>
    <v-icon icon="mdi-open-in-new" size="12" class="cargo-parent__ext" />
  </a>
</template>

<script setup lang="ts">
import { computed, inject, ref } from "vue";
import { useI18n } from "vue-i18n";
import { storeToRefs } from "pinia";
import { useShipmentStore } from "@shipment/stores/shipment.store";
import { detailHref } from "@shared/platform/navTargets";
import { HOST_CARGO_ID } from "./cargoParent";

const props = defineProps<{ placement: "header" | "origin" | "destination" }>();

const { t } = useI18n();
const { shipment } = storeToRefs(useShipmentStore());
const hostCargoId = inject(HOST_CARGO_ID, ref(0));

const cargoId = computed<number>(() => Number(shipment.value?.id_cargo ?? 0) || 0);
/** Lo calcula el API a partir de los punteros del cargo; sin él (consolidadas, API anterior) la etiqueta es neutra. */
const role = computed(() => shipment.value?.cargo_leg_role ?? null);

const visible = computed<boolean>(() => {
  if (cargoId.value <= 0 || cargoId.value === hostCargoId.value) return false;
  if (props.placement === "header") return true;
  if (!role.value) return false;
  // La recogida termina en la terminal; la entrega y el handler salen de ella.
  return props.placement === (role.value === "pickup" ? "destination" : "origin");
});

const label = computed<string>(() => {
  const key =
    props.placement === "header" && role.value
      ? `shipment.cargo_parent.${role.value}`
      : "shipment.cards.relations.cargo_link";
  return t(key, { id: cargoId.value });
});

const href = computed<string>(() => detailHref("cargo", cargoId.value));
</script>

<style scoped>
.cargo-parent {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 10px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 600;
  white-space: nowrap;
  text-decoration: none;
  background: rgba(var(--v-theme-primary), 0.1);
  color: rgb(var(--v-theme-primary));
  transition:
    background-color 0.14s ease,
    border-color 0.14s ease;
}
.cargo-parent:hover {
  background: rgba(var(--v-theme-primary), 0.18);
}
.cargo-parent--header {
  font-size: 12.5px;
  border: 1px solid rgba(var(--v-theme-primary), 0.45);
}
.cargo-parent--origin,
.cargo-parent--destination {
  margin-top: 4px;
}
.cargo-parent__ext {
  opacity: 0.6;
}
</style>
