import { computed, ref, type ComputedRef, type Ref } from "vue";
import { useI18n } from "vue-i18n";
import { storeToRefs } from "pinia";
import { useCargoStore } from "@cargo/stores/cargo.store";
import { useToastStore } from "@cargo/stores/toast.store";
import { useConfirm } from "@shared/anagrafiche/composables/useConfirm";
import { useTerminalAddressPrompt } from "@cargo/composables/useTerminalAddressPrompt";
import {
  airportRequiredKey,
  missingAirportSides,
} from "@cargo/utils/airportRequired";
import {
  linkedExpressService,
  type LinkedExpressTpc,
} from "@cargo/services/linked_express.service";

export type CargoLegRoleExt = "pickup" | "delivery" | "handler";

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

export interface CargoLegCreate {
  legId: ComputedRef<number>;
  creating: Ref<boolean>;
  /** Clave i18n del motivo por el que no se puede crear (falta un aeropuerto), o null. */
  airportMissingKey: ComputedRef<string | null>;
  openLabelKey: ComputedRef<string>;
  createLabelKey: ComputedRef<string>;
  /** Diálogo de «el terminal no tiene dirección»: el componente que use esto lo monta. */
  terminalPrompt: ReturnType<typeof useTerminalAddressPrompt>;
  /** Confirma, crea la expedición del tramo y recarga el cargo. Devuelve su id, o 0 si no se creó. */
  create: () => Promise<number>;
}

/**
 * Crear la expedición express de un tramo del cargo (recogida, entrega o handler): confirmación, propuesta de
 * dirección del terminal, POST y recarga. Lo comparten la tarjeta Direcciones (handler) y las pestañas de la ficha.
 */
export function useCargoLegCreate(
  role: CargoLegRoleExt | Ref<CargoLegRoleExt>,
): CargoLegCreate {
  const { t } = useI18n();
  const store = useCargoStore();
  const toasts = useToastStore();
  const confirmDialog = useConfirm();
  const terminalPrompt = useTerminalAddressPrompt();
  const { cargo } = storeToRefs(store);

  const roleName = computed<CargoLegRoleExt>(() =>
    typeof role === "string" ? role : role.value,
  );
  const cfg = computed(() => ROLE[roleName.value]);
  const legId = computed<number>(() => {
    const v = (cargo.value as Record<string, unknown> | null)?.[
      cfg.value.field
    ];
    const n = Number(v ?? 0);
    return Number.isFinite(n) ? n : 0;
  });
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

  async function create(): Promise<number> {
    const cargoId = Number(cargo.value?.id ?? store.id ?? 0);
    if (!cargoId || creating.value) return 0;
    // Crear una express es una acción con efecto (nueva expedición + enlace en el cargo): se confirma antes del POST.
    const ok = await confirmDialog.ask({
      title: t(cfg.value.create) as string,
      message: t("cargo.linked.create_confirm", {
        role: t(`cargo.linked.role_name_${roleName.value}`),
      }) as string,
      confirmLabel: t("cargo.linked.create_confirm_ok") as string,
    });
    if (!ok) return 0;
    creating.value = true;
    try {
      let res = await linkedExpressService.createFromCargo(
        cargoId,
        cfg.value.tpc,
      );
      // El terminal no tiene dirección de entrega: se ofrece proponerla (IA) o seguir sin ella.
      if (res.terminal_missing) {
        const choice = await terminalPrompt.ask(res.terminal_missing);
        if (choice === "cancel") return 0;
        res = await linkedExpressService.createFromCargo(
          cargoId,
          cfg.value.tpc,
          { allowMissingTerminalAddress: choice === "skip" },
        );
      }
      if (res.success && res.shipment_id > 0) {
        toasts.push(
          "success",
          t("cargo.linked.created", { id: res.shipment_id }) as string,
        );
        // Recarga el cargo para que aparezca el enlace (id_spediz_*).
        await store.load(cargoId);
        return res.shipment_id;
      }
      // No se muestra el `message` del API (llega en italiano).
      toasts.push(
        "error",
        t(
          res.error_code === "AIRPORT_REQUIRED"
            ? (airportMissingKey.value ?? "cargo.linked.create_error")
            : "cargo.linked.create_error",
        ) as string,
      );
      return 0;
    } catch {
      toasts.push("error", t("cargo.linked.create_error") as string);
      return 0;
    } finally {
      creating.value = false;
    }
  }

  return {
    legId,
    creating,
    airportMissingKey,
    openLabelKey: computed(() => cfg.value.open),
    createLabelKey: computed(() => cfg.value.create),
    terminalPrompt,
    create,
  };
}
