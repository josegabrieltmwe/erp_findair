import { http } from "./http";

/**
 * Share the courier label by email — recipients (client contacts) + send.
 * Backend: /api_courier_label_share_recipients + /api_courier_label_email.
 */

export interface LabelShareRecipient {
  id: number;
  email: string;
  name: string;
}

interface RecipientsEnvelope {
  success: boolean;
  data?: {
    shipment_id: number;
    recipients: LabelShareRecipient[];
    count: number;
  };
  error?: string;
}

interface ShareEnvelope {
  success: boolean;
  data?: { shipment_id: number; sent_to: string[] };
  message?: string;
  error?: string;
}

/** Response shape of /api_courier_label_email_bulk — same applied/skipped pattern as the other bulk actions. */
export interface LabelShareBulkResult {
  success: boolean;
  error?: string;
  applied?: number[];
  skipped?: Array<{ id: number; reason: string }>;
}

export type LabelShareFormat = "pdf" | "image";
export type LabelShareGrouping = "per_shipment" | "combined";

export const labelShareService = {
  /** Client contacts of the shipment, for the recipient autocomplete. */
  async recipients(shipmentId: number): Promise<LabelShareRecipient[]> {
    const res = await http<RecipientsEnvelope>(
      "/api_courier_label_share_recipients",
      { query: { shipment_id: shipmentId } },
    );
    return res?.data?.recipients ?? [];
  },

  /** Send the chosen document PDF to the recipients (+ optional CC). */
  send(
    shipmentId: number,
    recipients: string[],
    cc: string[] = [],
    docType: "ldv" | "courier_label" = "ldv",
    format: LabelShareFormat = "pdf",
    subject?: string,
  ): Promise<ShareEnvelope> {
    return http<ShareEnvelope>("/api_courier_label_email", {
      method: "POST",
      body: {
        shipment_id: shipmentId,
        recipients,
        cc,
        doc_type: docType,
        format,
        ...(subject ? { subject } : {}),
      },
    });
  },

  /**
   * Bulk send of the courier label (AWB) already generated for each shipment.
   * `grouping=per_shipment` (default): one email per shipment. `combined`:
   * one email, every shipment's label attached separately (capped at 25
   * shipments server-side). Shipments without a generated label are reported
   * in `skipped`, same applied/skipped pattern as the other bulk actions.
   */
  sendBulk(
    ids: number[],
    recipients: string[],
    cc: string[] = [],
    format: LabelShareFormat = "pdf",
    grouping: LabelShareGrouping = "per_shipment",
  ): Promise<LabelShareBulkResult> {
    return http<LabelShareBulkResult>("/api_courier_label_email_bulk", {
      method: "POST",
      body: { id: ids, recipients, cc, format, grouping },
    });
  },
};
