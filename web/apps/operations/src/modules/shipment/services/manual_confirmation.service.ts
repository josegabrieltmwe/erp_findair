import { http } from "./http";

/**
 * Expediciones «a confirmar» con un proveedor que solo cotiza (Agora).
 * GET  ajax_manual_confirmation?shipment_id=N → estado y si el usuario puede resolver
 * POST ajax_manual_confirmation?shipment_id=N {decision, awb?, client_message?, note?}; decision 'change_awb' corrige el AWB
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
  };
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
};
