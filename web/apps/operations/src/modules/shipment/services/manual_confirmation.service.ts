import { http } from "./http";

/**
 * Expediciones «a confirmar» con un proveedor que solo cotiza (Agora).
 * GET  ajax_manual_confirmation?shipment_id=N → estado y si el usuario puede resolver
 * POST ajax_manual_confirmation?shipment_id=N {decision, awb?, client_message?, note?}; decision 'change_awb' corrige el AWB
 * POST ajax_manual_confirmation?shipment_id=N {decision:'piece_refs', refs:{n_collo: ref}} guarda las referencias de Agora por bulto
 */
export interface ManualConfirmation {
  status: "pending" | "confirmed" | "rejected";
  supplier?: string;
  reference?: string;
  note?: string;
  client_message?: string;
  refunded?: string | null;
  cancelled?: boolean;
}

/** Bulto con su referencia: la de Agora (`ref`) o, si no hay, el segnacollo de TMWE (`code`). */
export interface ShipmentPiece {
  n_collo: number;
  collo_id: number;
  segnacollo: string;
  ref: string;
  code: string;
  source: "agora" | "tmwe";
}

/** Datos de la oferta elegida del proveedor: modo de transporte, tránsito, validez y transportistas. */
export interface SupplierOfferInfo {
  mode: "air" | "rail" | "road" | "parcel" | null;
  transit_days: number | null;
  valid_to: string | null;
  owners: string[];
}

export interface ManualConfirmationResponse {
  success: boolean;
  error?: { code?: string };
  data?: {
    shipment_id: number;
    confirmation: ManualConfirmation | null;
    can_resolve: boolean;
    can_change_awb?: boolean;
    /** Lo que se reembolsaría al rechazar; null si no hubo cobro por pasarela. */
    refund?: string | null;
    /** Solo personal y proveedor de confirmación manual; null en el resto. */
    pieces?: ShipmentPiece[] | null;
    /** Solo personal y proveedor de confirmación manual; null en el resto. */
    offer?: SupplierOfferInfo | null;
  };
}

export interface PieceRefsResponse {
  success: boolean;
  error?: { code?: string };
  data?: { shipment_id: number; pieces: ShipmentPiece[] };
}

export interface ManualConfirmationDecision {
  decision: "confirmed" | "rejected" | "change_awb";
  awb?: string;
  client_message?: string;
  note?: string;
}

export const manualConfirmationService = {
  get(shipment_id: number): Promise<ManualConfirmationResponse> {
    return http<ManualConfirmationResponse>("/ajax_manual_confirmation", {
      query: { shipment_id },
    });
  },

  resolve(
    shipment_id: number,
    body: ManualConfirmationDecision,
  ): Promise<ManualConfirmationResponse> {
    return http<ManualConfirmationResponse>("/ajax_manual_confirmation", {
      method: "POST",
      query: { shipment_id },
      body,
    });
  },

  savePieceRefs(
    shipment_id: number,
    refs: Record<number, string>,
  ): Promise<PieceRefsResponse> {
    return http<PieceRefsResponse>("/ajax_manual_confirmation", {
      method: "POST",
      query: { shipment_id },
      body: { decision: "piece_refs", refs },
    });
  },
};
