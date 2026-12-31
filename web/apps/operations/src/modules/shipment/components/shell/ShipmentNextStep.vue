<template>
  <v-btn
    v-if="step !== 'done'"
    color="primary"
    variant="flat"
    size="small"
    rounded="lg"
    :prepend-icon="meta.icon"
    :loading="busy"
    :data-testid="`next-step-${step}`"
    class="me-2 text-none"
    @click="run"
  >
    {{ t(`platform.next_step.${step}`) }}
  </v-btn>
</template>

<script setup lang="ts">
/**
 * Botón del siguiente paso en la barra superior. Cada paso reutiliza una acción que ya existe en la ficha:
 * controlar (campo `controllata`), generar AWB o imprimir etiqueta (abre el menú de la tarjeta Servicio),
 * seguir el tracking (drawer), facturar (nueva factura de la SPA de facturación). Nada se hace a escondidas:
 * salvo «controlar», que es un cambio de un campo, el botón solo lleva a la acción con su propia confirmación.
 */
import { computed, nextTick, ref } from "vue";
import { useI18n } from "vue-i18n";
import { storeToRefs } from "pinia";
import { useShipmentStore } from "@shipment/stores/shipment.store";
import { useUiStore } from "@shipment/stores/ui.store";
import { useToastStore } from "@shipment/stores/toast.store";
import { useShipmentState } from "@shipment/composables/useShipmentState";
import {
  nextShipmentStep,
  type ShipmentNextStep,
} from "@shipment/composables/shipmentNextStep";
import { shipmentBillUrl } from "@shipment/utils/billUrl";

const { t } = useI18n();
const store = useShipmentStore();
const ui = useUiStore();
const toasts = useToastStore();
const { shipment } = storeToRefs(store);
const { readonly } = useShipmentState(shipment);
const busy = ref(false);

const step = computed<ShipmentNextStep>(() => {
  const s = nextShipmentStep(shipment.value);
  // Una ficha bloqueada no se puede marcar como controlada desde aquí.
  return s === "check" && readonly("controllata") ? "done" : s;
});

const ICONS: Record<ShipmentNextStep, string> = {
  check: "mdi-check-circle-outline",
  generate_awb: "mdi-truck-plus-outline",
  print_label: "mdi-printer",
  track: "mdi-truck-fast",
  invoice: "mdi-receipt-text-plus-outline",
  done: "mdi-check",
};
const meta = computed(() => ({ icon: ICONS[step.value] }));

/** Abre el menú de documentos de la tarjeta Servicio, donde viven generar AWB y etiquetas. */
async function openAwbMenu(): Promise<void> {
  await nextTick();
  const btn = document.querySelector<HTMLElement>(
    '[data-testid="awb-docs-btn"]',
  );
  if (!btn) return;
  btn.scrollIntoView({ behavior: "smooth", block: "center" });
  btn.click();
}

async function run(): Promise<void> {
  switch (step.value) {
    case "check": {
      busy.value = true;
      try {
        const ok = await store.update({ controllata: "S" });
        if (ok) toasts.push("success", t("platform.next_step.checked"));
      } finally {
        busy.value = false;
      }
      return;
    }
    case "generate_awb":
    case "print_label":
      await openAwbMenu();
      return;
    case "track":
      ui.openTracking();
      return;
    case "invoice": {
      const s = shipment.value as {
        id_cliente?: string | number;
        id?: string | number;
      } | null;
      window.open(
        shipmentBillUrl(Number(s?.id_cliente ?? 0), Number(s?.id ?? 0)),
        "_blank",
        "noopener",
      );
      return;
    }
    default:
      return;
  }
}
</script>
