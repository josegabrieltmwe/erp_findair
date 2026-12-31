import { computed, ref, type ComputedRef, type Ref } from "vue";
import { storeToRefs } from "pinia";
import { useI18n } from "vue-i18n";
import { useCargoStore } from "@cargo/stores/cargo.store";
import { useUiStore } from "@cargo/stores/ui.store";
import { useToastStore } from "@cargo/stores/toast.store";
import { clientOfferService } from "@cargo/services/client_offer.service";

/** Acciones que la ficha de cargo ofrece como «siguiente paso» según el estado de la oferta. */
export type CargoStepKey =
  | "send_offer"
  | "mark_accepted"
  | "mark_rejected"
  | "assign_awb";

export interface CargoStep {
  key: CargoStepKey;
  icon: string;
}

/**
 * Siguiente paso del cargo (puro sobre `gestione`, `offerta` y `AWB_forn`):
 *  - sin oferta enviada → enviar la oferta al cliente;
 *  - oferta enviada o vista por el cliente → marcarla aceptada;
 *  - oferta aceptada sin MAWB → asignar el MAWB;
 *  - rechazada, o aceptada con MAWB → ninguno (el resto se hace desde los menús).
 */
export function cargoNextStep(c: {
  gestione?: string | null;
  offerta?: string | null;
  AWB_forn?: string | null;
}): CargoStep | null {
  const offer = String(c.offerta ?? "N");
  const gestione = String(c.gestione ?? "N");
  if (offer === "R") return null;
  if (offer === "A") {
    return String(c.AWB_forn ?? "").trim() === ""
      ? { key: "assign_awb", icon: "mdi-file-document-edit-outline" }
      : null;
  }
  if (offer === "V" || gestione === "O")
    return { key: "mark_accepted", icon: "mdi-check" };
  return { key: "send_offer", icon: "mdi-email-fast-outline" };
}

export function useCargoNextStep(): {
  step: ComputedRef<CargoStep | null>;
  busy: Ref<boolean>;
  label: (key: CargoStepKey) => string;
  run: (key: CargoStepKey) => Promise<void>;
  /** Acciones de estado que se pueden ofrecer ahora (para el menú de estado). */
  statusActions: ComputedRef<CargoStepKey[]>;
} {
  const { t } = useI18n();
  const store = useCargoStore();
  const ui = useUiStore();
  const toasts = useToastStore();
  const { cargo } = storeToRefs(store);
  const busy = ref(false);

  const step = computed(() =>
    cargo.value ? cargoNextStep(cargo.value) : null,
  );

  const statusActions = computed<CargoStepKey[]>(() => {
    const c = cargo.value;
    if (!c) return [];
    const offer = String(c.offerta ?? "N");
    const out: CargoStepKey[] = [];
    if (step.value) out.push(step.value.key);
    if (offer !== "R" && offer !== "A") out.push("mark_rejected");
    if (offer === "R") out.push("send_offer");
    return [...new Set(out)];
  });

  function label(key: CargoStepKey): string {
    return t(`platform.ops.cargo_step.${key}`);
  }

  async function setOffer(code: "A" | "R"): Promise<void> {
    if (!store.id) return;
    busy.value = true;
    try {
      const r = await clientOfferService.setStatus(Number(store.id), code);
      if (r.success) {
        toasts.push("success", t("cargo.toast.offer_saved"));
        await store.refreshQuiet();
      } else {
        toasts.push("error", r.error ?? "Save failed");
      }
    } finally {
      busy.value = false;
    }
  }

  async function run(key: CargoStepKey): Promise<void> {
    if (busy.value) return;
    if (key === "send_offer") ui.openCotizacionModal("client");
    else if (key === "assign_awb") ui.openModal("mawb");
    else if (key === "mark_accepted") await setOffer("A");
    else if (key === "mark_rejected") await setOffer("R");
  }

  return { step, busy, label, run, statusActions };
}
