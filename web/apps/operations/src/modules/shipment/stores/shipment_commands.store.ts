import { defineStore } from "pinia";
import { reactive, shallowReactive } from "vue";

/**
 * Operaciones de la ficha que ejecuta la tarjeta Servicio (impresión de LDV y etiquetas, AWB, anulación, borrado).
 * Los diálogos y los composables que las hacen viven allí; la cabecera de la ficha (menú «Más operaciones») y el
 * botón de siguiente paso las lanzan por aquí, sin duplicar la lógica ni montar los diálogos dos veces.
 */
export type ShipmentCommand =
  | "ldv_print"
  | "ldv_image"
  | "ldv_pdf"
  | "ldv_mail"
  | "label_print"
  | "labels_view"
  | "labels_pdf"
  | "labels_share"
  | "awb_generate"
  | "awb_cancel"
  | "awb_reset"
  | "shipment_delete"
  | "rfq_send"
  | "rfq_view"
  | "notice_send"
  | "partner_send"
  | "partner_view";

export interface ShipmentCommandState {
  /** AWB actual del courier (vacío = sin generar). */
  awb: string;
  /** Hay proveedor con reserva automática: sin él «Generar AWB» solo asigna a mano. */
  hasCourier: boolean;
  /** La expedición ya tiene courier asignado (permite el aviso al courier). */
  hasFornitore: boolean;
  /** Solicitudes de precio enviadas a couriers / ofertas a partners y cuántas han contestado. */
  rfqTotal: number;
  rfqReplied: number;
  partnerTotal: number;
  partnerReplied: number;
  /** Comandos en curso (para mostrar el spinner y evitar el doble clic). */
  busy: Partial<Record<ShipmentCommand, boolean>>;
}

export const useShipmentCommandsStore = defineStore("shipmentCommands", () => {
  const handlers = shallowReactive<
    Partial<Record<ShipmentCommand, () => void | Promise<void>>>
  >({});
  const state = reactive<ShipmentCommandState>({
    awb: "",
    hasCourier: false,
    hasFornitore: false,
    rfqTotal: 0,
    rfqReplied: 0,
    partnerTotal: 0,
    partnerReplied: 0,
    busy: {},
  });

  /** La tarjeta Servicio registra sus manejadores al montarse y devuelve la función que los retira. */
  function register(
    map: Partial<Record<ShipmentCommand, () => void | Promise<void>>>,
  ): () => void {
    Object.assign(handlers, map);
    return () => {
      for (const k of Object.keys(map) as ShipmentCommand[]) delete handlers[k];
      // Sin tarjeta Servicio montada (cambio de registro) no queda el estado del registro anterior.
      state.awb = "";
      state.hasCourier = false;
      state.hasFornitore = false;
      state.rfqTotal = 0;
      state.rfqReplied = 0;
      state.partnerTotal = 0;
      state.partnerReplied = 0;
      state.busy = {};
    };
  }

  function available(cmd: ShipmentCommand): boolean {
    return typeof handlers[cmd] === "function";
  }

  async function run(cmd: ShipmentCommand): Promise<boolean> {
    const fn = handlers[cmd];
    if (!fn) return false;
    await fn();
    return true;
  }

  return { state, register, available, run };
});
