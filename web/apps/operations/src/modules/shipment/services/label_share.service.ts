import { http } from "./http";
import {
  LabelShareJobError,
  pollLabelShareJob,
  type LabelShareJob,
} from "./label_share.logic";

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
   * Envío masivo por correo del documento elegido: la etiqueta (AWB) del courier o la LDV. Se hace SIEMPRE en
   * segundo plano: la petición encola y la pantalla consulta el avance (ver label_share.logic). Así el envío
   * aguanta la demora del worker de imágenes y la carga del servidor sin retener la petición. Las expediciones que
   * no se pudieron enviar vuelven en `skipped` con su motivo; si alguna etiqueta aún se está generando no se envía
   * nada (LABEL_PENDING) y se puede reintentar al momento.
   * `grouping=per_shipment`: un correo por expedición. `combined`: un correo con un adjunto por expedición (máx. 25).
   */
  async sendBulk(
    ids: number[],
    recipients: string[],
    cc: string[] = [],
    format: LabelShareFormat = "pdf",
    grouping: LabelShareGrouping = "per_shipment",
    docType: "courier_label" | "ldv" = "courier_label",
    onProgress?: (done: number, total: number) => void,
  ): Promise<LabelShareBulkResult> {
    const queued = await http<unknown>("/api_courier_label_email_bulk", {
      method: "POST",
      body: {
        id: ids,
        recipients,
        cc,
        format,
        grouping,
        doc_type: docType,
        async: 1,
      },
    });
    const q = unwrapEnvelope<{ job_id?: number }>(queued);
    const jobId = Number(q?.job_id ?? 0);
    if (!jobId) {
      return { success: false, error: "label_share_not_queued" };
    }
    try {
      const r = await pollLabelShareJob(jobId, {
        status: async (id) => {
          const res = await http<unknown>("/api_courier_label_email_bulk", {
            query: { job_id: id },
          });
          return unwrapEnvelope<{ job: LabelShareJob }>(res).job;
        },
        sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
        onProgress,
      });
      return { success: true, applied: r.applied, skipped: r.skipped };
    } catch (e) {
      if (e instanceof LabelShareJobError) {
        return { success: false, error: e.message };
      }
      throw e;
    }
  },
};

function unwrapEnvelope<T>(res: unknown): T {
  const r = res as { data?: T } | T;
  return ((r as { data?: T })?.data ?? r) as T;
}
