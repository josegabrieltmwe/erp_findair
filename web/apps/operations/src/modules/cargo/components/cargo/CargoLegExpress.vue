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
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import { storeToRefs } from "pinia";
import { useCargoStore } from "@cargo/stores/cargo.store";
import TerminalAddressDialog from "@cargo/components/cargo/TerminalAddressDialog.vue";
import { useTerminalAddressPrompt } from "@cargo/composables/useTerminalAddressPrompt";
import {
  airportRequiredKey,
  missingAirportSides,
} from "@cargo/utils/airportRequired";
import { useToastStore } from "@cargo/stores/toast.store";
import { useConfirm } from "@shared/anagrafiche/composables/useConfirm";
import {
  linkedExpressService,
  type LinkedExpressTpc,
} from "@cargo/services/linked_express.service";
import { detailHref } from "@shared/platform/navTargets";

const props = defineProps<{ role: "pickup" | "delivery" | "handler" }>();

const { t } = useI18n();
const store = useCargoStore();
const toasts = useToastStore();
const confirmDialog = useConfirm();
const terminalPrompt = useTerminalAddressPrompt();
const { cargo } = storeToRefs(store);

const ROLE = {
  pickup: {
    field: "id_spediz_part",
    tpc: "P" as LinkedExpressTpc,
    open: "cargo.linked.pickup_express",
    create: "cargo.linked.create_pickup",
  },
  delivery: {
    field: "id_spediz_dest",
    tpc: "D" as LinkedExpressTpc,
    open: "cargo.linked.delivery_express",
    create: "cargo.linked.create_delivery",
  },
  handler: {
    field: "id_spediz_handl",
    tpc: "H" as LinkedExpressTpc,
    open: "cargo.linked.handler_express",
    create: "cargo.linked.create_handler",
  },
} as const;

const cfg = computed(() => ROLE[props.role]);
const legId = computed<number>(() => {
  const v = (cargo.value as Record<string, unknown> | null)?.[cfg.value.field];
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
});
const openLabelKey = computed(() => cfg.value.open);
const createLabelKey = computed(() => cfg.value.create);

const creating = ref(false);

/** Sin el aeropuerto que este tramo necesita no se puede crear (el API también lo rechaza: AIRPORT_REQUIRED). */
const airportMissingKey = computed(() =>
  airportRequiredKey(
    missingAirportSides(
      cargo.value as Record<string, unknown> | null,
      cfg.value.tpc,
    ),
  ),
);

/** Abre el detalle de la expedición express en una NUEVA pestaña. */
function openInNewTab(id: number): void {
  window.open(detailHref("shipment", id), "_blank", "noopener");
}

async function createLeg(): Promise<void> {
  const cargoId = Number(cargo.value?.id ?? store.id ?? 0);
  if (!cargoId || creating.value) return;
  // Crear una express es una acción con efecto (nueva expedición + enlace en
  // el cargo): se confirma antes del POST.
  const ok = await confirmDialog.ask({
    title: t(createLabelKey.value) as string,
    message: t("cargo.linked.create_confirm", {
      role: t(`cargo.linked.role_name_${props.role}`),
    }) as string,
    confirmLabel: t("cargo.linked.create_confirm_ok") as string,
  });
  if (!ok) return;
  creating.value = true;
  try {
    let res = await linkedExpressService.createFromCargo(
      cargoId,
      cfg.value.tpc,
    );
    // El terminal no tiene dirección de entrega: se ofrece proponerla (IA) o seguir sin ella.
    if (res.terminal_missing) {
      const choice = await terminalPrompt.ask(res.terminal_missing);
      if (choice === "cancel") return;
      res = await linkedExpressService.createFromCargo(cargoId, cfg.value.tpc, {
        allowMissingTerminalAddress: choice === "skip",
      });
    }
    if (res.success && res.shipment_id > 0) {
      toasts.push(
        "success",
        t("cargo.linked.created", { id: res.shipment_id }) as string,
      );
      // Abre la nueva expedición en pestaña nueva.
      openInNewTab(res.shipment_id);
      // Refresca el cargo para que aparezca el enlace (id_spediz_*).
      await store.load(cargoId);
    } else {
      // No se muestra el `message` del API (llega en italiano).
      toasts.push(
        "error",
        t(
          res.error_code === "AIRPORT_REQUIRED"
            ? (airportRequiredKey(
                missingAirportSides(
                  cargo.value as Record<string, unknown> | null,
                  cfg.value.tpc,
                ),
              ) ?? "cargo.linked.create_error")
            : "cargo.linked.create_error",
        ) as string,
      );
    }
  } catch {
    toasts.push("error", t("cargo.linked.create_error") as string);
  } finally {
    creating.value = false;
  }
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
