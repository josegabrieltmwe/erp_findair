/** Llamada al API de cada acción por lote sin diálogo propio. La usan el listado de envíos y las colas de la home. */
import type { ShipmentBulkActionId } from "@shipment/listing/shipment-work-views";
import { shipmentService } from "@shipment/services/shipment.service";
import {
  INCOMPLETE_SKIP_REASON,
  incompleteSkipText,
} from "@shared/listing/incompleteShipment";

export const BULK_ACTION_ICONS: Record<ShipmentBulkActionId, string> = {
  control: "mdi-check-bold",
  depart: "mdi-airplane-takeoff",
  transit: "mdi-truck-fast-outline",
  deliver: "mdi-package-variant-closed-check",
  archive: "mdi-archive-outline",
  tracking: "mdi-radar",
  pickup_send: "mdi-send-outline",
  pickup_confirm: "mdi-check-circle-outline",
  pickup_picked: "mdi-package-up",
  pickup_failed: "mdi-alert-circle-outline",
  pickup_reset: "mdi-restore",
  cod_collected: "mdi-cash-check",
  cod_bank: "mdi-bank-transfer",
  cod_annul: "mdi-cash-remove",
  delete: "mdi-delete-outline",
  delete_force: "mdi-delete-alert-outline",
  add_supplement: "mdi-tag-plus-outline",
  send_label_email: "mdi-email-arrow-right-outline",
  send_ldv_email: "mdi-file-send-outline",
  send_ldv_mittente: "mdi-email-fast-outline",
  create_prese: "mdi-package-variant-plus",
};

/** Cada acción llama a UN endpoint con el set completo; el API autoriza todo o nada (403 si un id no es del usuario). */
export function bulkRunner(
  action: ShipmentBulkActionId,
): ((ids: number[]) => ReturnType<typeof shipmentService.bulkControl>) | null {
  switch (action) {
    case "control":
      return (ids) => shipmentService.bulkControl(ids);
    case "archive":
      return (ids) => shipmentService.bulkArchive(ids);
    case "depart":
      return (ids) => shipmentService.bulkDelivery(ids, "2");
    case "transit":
      return (ids) => shipmentService.bulkDelivery(ids, "3");
    case "deliver":
      return (ids) => shipmentService.bulkDelivery(ids, "7");
    case "pickup_send":
      return (ids) => shipmentService.bulkPickup(ids, "W");
    case "pickup_confirm":
      return (ids) => shipmentService.bulkPickup(ids, "C");
    case "pickup_picked":
      return (ids) => shipmentService.bulkPickup(ids, "E");
    case "pickup_failed":
      return (ids) => shipmentService.bulkPickup(ids, "F");
    case "pickup_reset":
      return (ids) => shipmentService.bulkPickup(ids, "N");
    case "cod_collected":
      return (ids) => shipmentService.bulkCod(ids, "C");
    case "cod_bank":
      return (ids) => shipmentService.bulkCod(ids, "B");
    case "cod_annul":
      return (ids) => shipmentService.bulkCod(ids, "CLC");
    case "delete":
      return (ids) => shipmentService.bulkDelete(ids);
    default:
      return null;
  }
}

/** Motivo de omisión legible: las incompletas dicen qué les falta; los códigos cortos se traducen. */
export function bulkReasonLabel(
  t: (key: string, params?: Record<string, unknown>) => string,
  te: (key: string) => boolean,
) {
  return (reason: string, skipped?: Parameters<typeof incompleteSkipText>[0]): string => {
    if (reason === INCOMPLETE_SKIP_REASON) return incompleteSkipText(skipped, t);
    const key = `listing.bulk.skip_reason.${reason}`;
    return te(key) ? t(key) : reason;
  };
}
