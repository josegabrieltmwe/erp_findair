import { http } from "./http";

/**
 * Expediciones «a confirmar» con un proveedor que solo cotiza (Agora).
 * GET  ajax_manual_confirmation?shipment_id=N → estado y si el usuario puede resolver
 * POST ajax_manual_confirmation?shipment_id=N {decision, reference?, note?}
 */
export interface ManualConfirmation {
  status: "pending" | "confirmed" | "rejected";
  supplier?: string;
  reference?: string;
  note?: string;
}

export interface ManualConfirmationResponse {
  success: boolean;
  data?: {
    shipment_id: number;
    confirmation: ManualConfirmation | null;
    can_resolve: boolean;
  };
}

export const manualConfirmationService = {
  get(shipment_id: number): Promise<ManualConfirmationResponse> {
    return http<ManualConfirmationResponse>("/ajax_manual_confirmation", {
      query: { shipment_id },
    });
  },

  resolve(
    shipment_id: number,
    decision: "confirmed" | "rejected",
    reference: string,
    note: string,
  ): Promise<ManualConfirmationResponse> {
    return http<ManualConfirmationResponse>("/ajax_manual_confirmation", {
      method: "POST",
      query: { shipment_id },
      body: { decision, reference, note },
    });
  },
};
