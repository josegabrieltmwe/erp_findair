/**
 * einvoice.service — Documentos fiscales y estado SDI. Consume los Web_*:
 *   - PDF binario (api_invoice_pdf?format=pdf)
 *   - e-invoice país (api_invoice_einvoice — IT XML / NL JSON SnelStart)
 *   - estado SDI + timeline (api_invoice_sdi_status)
 *   - nota de crédito (api_credit_notes)
 */
import type {
  AutofacturaPreview,
  AutofacturaResult,
} from "./autofattura.logic";
import { http } from "./http";
import type { CreditRemaining } from "./creditNote.logic";

export interface PdfResult {
  invoice_id: number;
  file_name: string;
  mime_type: string;
  base_64: string;
}

export interface EInvoiceDoc {
  invoice_id: number;
  country: string;
  filename: string;
  mime_type?: string;
  content?: string;
  document?: string;
  validation: { valid: boolean; errors: string[] };
  /** Avisos no bloqueantes del builder (ej. EndpointID Peppol asumido por formato). */
  warnings?: string[];
}

export interface TimelineEvent {
  at: string;
  type: string;
  label: string;
  meta: Record<string, unknown>;
}

export interface SdiStatus {
  invoice_id: number;
  stato_sdi: string;
  stato_label: string;
  valid_transitions: string[];
  locked: boolean;
  timeline: TimelineEvent[];
}

/** Lo que el API sabe antes de enviar la factura por correo (`api_invoice_einvoice?mail_info=1`). */
export interface InvoiceMailInfo {
  recipients: { to: string[]; pec: string[]; bookkeeper: string[] };
  sends: {
    id: number;
    dest_msg: string;
    esito: string;
    insert_datetime: string;
    file1_nome: string | null;
  }[];
}

export interface InvoiceMailSent {
  invoice_id: number;
  sent_to: string[];
  attachments?: unknown[];
  warnings?: string[];
  docsstory_id?: number | null;
}

/** `to` omitido = todos los destinatarios que constan del cliente; el API solo admite un subconjunto de ellos. */
export function buildSendEmailBody(id: number, to?: string[]) {
  return { id, send_email: 1, ...(to && to.length ? { to } : {}) };
}

/** Estados de esito que TMWE puede fijar a mano (el resto los gestiona el envío real al SDI). */
export const MANUAL_SDI_STATES = ["O", "K", "W"] as const;
export type ManualSdiState = (typeof MANUAL_SDI_STATES)[number];

export function buildSdiOverrideBody(
  id: number,
  state: ManualSdiState,
  reason: string,
) {
  return { id_fattura: id, new_state: state, response_message: reason.trim() };
}

/** Resultado del ZIP de documentos de e-factura (`api_invoice_einvoice?zip=1`). */
export interface EInvoiceZip {
  filename: string;
  mime_type: string;
  /** ZIP en base64. */
  content: string;
  count: number;
  skipped: { id: number; reason: string }[];
  /** Incluidas pero que no pasan la validación del documento. */
  invalid: number[];
}

/** Tope de facturas por ZIP (el API rechaza más). */
export const ZIP_MAX_INVOICES = 100;

/** Ids únicos y válidos, en orden, sin pasar del tope: lo que la pantalla manda al API. */
export function zipIds(ids: (number | string)[]): number[] {
  const out: number[] = [];
  for (const raw of ids) {
    const n = Number(raw);
    if (Number.isInteger(n) && n > 0 && !out.includes(n)) out.push(n);
    if (out.length === ZIP_MAX_INVOICES) break;
  }
  return out;
}

export const einvoiceService = {
  /** PDF binario (base64). */
  pdf(id: number) {
    return http<PdfResult>(`/api_invoice_pdf?id=${id}&format=pdf`);
  },

  /** Documento e-invoice del país emisor, para descarga. */
  einvoice(id: number) {
    return http<EInvoiceDoc>(`/api_invoice_einvoice?id=${id}&download=1`);
  },

  /** Vista previa (sin efectos) de la autofactura de una pasiva; si ya existe, devuelve la guardada. */
  async autofacturaPreview(
    id: number,
    tipoOperazione: string,
  ): Promise<AutofacturaPreview> {
    const res = await http<{ data: AutofacturaPreview }>(
      `/api_invoice_einvoice_autofattura?id=${id}&tipo_operazione=${encodeURIComponent(tipoOperazione)}`,
    );
    return res.data;
  },

  /** Genera la autofactura (numera en su serie y la pone en la cola de envíos). Idempotente. */
  async autofacturaGenerate(
    id: number,
    tipoOperazione: string,
  ): Promise<AutofacturaResult> {
    const res = await http<{ data: AutofacturaResult }>(
      "/api_invoice_einvoice_autofattura",
      { method: "POST", body: { id, tipo_operazione: tipoOperazione } },
    );
    return res.data;
  },

  /** Destinatarios que constan del cliente y últimos envíos de esta factura. */
  async mailInfo(id: number): Promise<InvoiceMailInfo> {
    const res = await http<{ data: InvoiceMailInfo }>(
      `/api_invoice_einvoice?id=${id}&mail_info=1`,
    );
    const d = res.data;
    return {
      recipients: {
        to: d?.recipients?.to ?? [],
        pec: d?.recipients?.pec ?? [],
        bookkeeper: d?.recipients?.bookkeeper ?? [],
      },
      sends: d?.sends ?? [],
    };
  },

  /** Envía la factura por correo (asíncrono: el API la encola y devuelve a quién). */
  async sendEmail(id: number, to?: string[]): Promise<InvoiceMailSent> {
    const res = await http<{ data: InvoiceMailSent }>(
      `/api_invoice_einvoice?op=send_email`,
      { method: "POST", body: buildSendEmailBody(id, to) },
    );
    return res.data;
  },

  /** Estado SDI + timeline + flag locked. */
  sdiStatus(id: number, signal?: AbortSignal) {
    return http<SdiStatus>(`/api_invoice_sdi_status?id=${id}`, { signal });
  },

  /** ZIP con el documento de e-factura de varias facturas. */
  async zip(ids: number[]): Promise<EInvoiceZip> {
    const res = await http<{ data: EInvoiceZip }>(
      `/api_invoice_einvoice?zip=1&ids=${ids.join(",")}`,
    );
    const d = res.data;
    return { ...d, skipped: d?.skipped ?? [], invalid: d?.invalid ?? [] };
  },

  /** Fija el estado SDI a mano (solo TMWE; el API exige motivo y valida la transición). */
  async overrideSdi(
    id: number,
    state: ManualSdiState,
    reason: string,
  ): Promise<void> {
    await http(`/api_invoice_sdi_status?op=override`, {
      method: "POST",
      body: buildSdiOverrideBody(id, state, reason),
    });
  },

  /** Transmite por el canal del país (IT=SDI, NL file=export). */
  transmit(id: number) {
    return http<{ state: string; reference: string; mode?: string }>(
      `/api_invoice_einvoice?op=transmit`,
      {
        method: "POST",
        body: { id, transmit: 1 },
      },
    );
  },

  /** Importes ya acreditados / pendientes de acreditar de una factura. */
  async creditRemaining(invoiceId: number): Promise<CreditRemaining> {
    const r = await http<{ data?: CreditRemaining } & Partial<CreditRemaining>>(
      `/api_credit_notes`,
      { query: { remaining_for: invoiceId } },
    );
    const d = (r.data ?? r) as CreditRemaining;
    return {
      original_netto: Number(d.original_netto ?? 0),
      original_iva: Number(d.original_iva ?? 0),
      credited_netto: Number(d.credited_netto ?? 0),
      credited_iva: Number(d.credited_iva ?? 0),
      remaining_netto: Number(d.remaining_netto ?? 0),
      remaining_iva: Number(d.remaining_iva ?? 0),
    };
  },

  /** Crea una nota de crédito (TD04) con motivo validado. */
  createCreditNote(
    originalInvoiceId: number,
    items: unknown[],
    motivo: string,
    note?: string,
  ) {
    return http<{ id: number }>(`/api_credit_notes?op=create`, {
      method: "POST",
      body: {
        original_invoice_id: originalInvoiceId,
        items,
        motivo,
        ...(note && note.trim() ? { note: note.trim() } : {}),
      },
    });
  },

  /**
   * Remedia una factura RECHAZADA por SDI (stato_sdi='K'): emite una nota de
   * crédito TD04 que la anula + reasigna sus expediciones. Backend copia las
   * líneas de la original (no requiere items).
   */
  remediateRejected(originalInvoiceId: number, motivo = "errore") {
    return http<{ data?: { id: number } }>(`/api_credit_notes?op=create`, {
      method: "POST",
      body: { original_invoice_id: originalInvoiceId, remediate: 1, motivo },
    });
  },
};

/** Convierte un base64 en descarga de fichero en el navegador. */
export function downloadBase64(
  base64: string,
  filename: string,
  mime = "application/octet-stream",
): void {
  const bytes = atob(base64);
  const arr = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) arr[i] = bytes.charCodeAt(i);
  const blob = new Blob([arr], { type: mime });
  triggerDownload(URL.createObjectURL(blob), filename);
}

/** Convierte texto plano (XML/JSON) en descarga de fichero. */
export function downloadText(
  text: string,
  filename: string,
  mime = "application/octet-stream",
): void {
  const blob = new Blob([text], { type: mime });
  triggerDownload(URL.createObjectURL(blob), filename);
}

function triggerDownload(url: string, filename: string): void {
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
