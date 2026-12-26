import { createHttpClient } from "@tmwe/shared-frontend/http";

/**
 * Captura de contrareembolsos con el móvil (la pantalla a la que lleva el QR del lote). No hay usuario: la sesión la abrió el
 * OTP del QR (`bootstrapOtp`, tipo `cod_capture`) y el BFF pone `id` y `otp` desde su concesión; aquí no se envía ninguno
 * de los dos. Backend: `GET public_cod_session`, `POST public_cod_upload`, `POST public_cod_save`.
 *
 * El API contesta 200 `{ found: false }` ante cualquier enlace que no sirva (caducado, cerrado, OTP malo): no hay oráculo.
 */

export type CaptureRole = "summary" | "contrassegno";

export interface CaptureFile {
  id: number;
  ruolo: CaptureRole;
  n_righe: number;
  stato_proc:
    | "pending"
    | "queued"
    | "extracted"
    | "failed"
    | "reviewed"
    | "applied"
    | "rejected";
  error_msg: string | null;
}

export interface CaptureCheck {
  id: number;
  file_id: number;
  fonte: string | null;
  numero_assegno: string | null;
  banca: string | null;
  documento: string | null;
  importo_cents: number;
  importo: string;
  valuta: string | null;
  confidence: number;
  source: string;
  reviewed: boolean;
}

export interface CaptureState {
  session: {
    id: number;
    bill_no: string | null;
    bill_date: string | null;
    descriz: string | null;
    files_count: number;
    max_files: number;
  };
  files: CaptureFile[];
  checks: CaptureCheck[];
  captured: { count: number; cents: number; amount: string };
}

export interface CaptureEnvelope<T> {
  success: boolean;
  found?: boolean;
  data?: T;
}

export interface CaptureReviewRow {
  id: number;
  numero_assegno?: string;
  banca?: string;
  documento?: string;
  importo?: string;
}

export interface UploadResult {
  file_id: number;
  ruolo: CaptureRole;
  queued: boolean;
  notice?: string | null;
}

const http = createHttpClient({
  basePath: () =>
    (typeof window !== "undefined" && window.__TMWE_OPERATIONS__?.basePath) ||
    "/bff/v1",
  loginUrl: "/erp/",
});

export const codCapturePublicService = {
  /** Estado del lote: qué se ha fotografiado y qué se leyó de cada hoja. `found: false` si el enlace ya no sirve. */
  session(): Promise<CaptureEnvelope<CaptureState>> {
    return http<CaptureEnvelope<CaptureState>>("/public_cod_session");
  },

  /** Sube la foto de una hoja (base64 sin cabecera). Se guarda y se encola: la lectura llega por el sondeo de `session()`. */
  upload(
    ruolo: CaptureRole,
    contentBase64: string,
    mimeType: string,
  ): Promise<CaptureEnvelope<UploadResult>> {
    return http<CaptureEnvelope<UploadResult>>("/public_cod_upload", {
      method: "POST",
      body: { ruolo, content: contentBase64, mime_type: mimeType },
    });
  },

  /** Guarda lo que la persona corrigió mirando el papel: queda «revisado», no aprobado. */
  save(
    checks: CaptureReviewRow[],
  ): Promise<
    CaptureEnvelope<{ updated: number; errors: string[]; state: CaptureState }>
  > {
    return http<
      CaptureEnvelope<{
        updated: number;
        errors: string[];
        state: CaptureState;
      }>
    >("/public_cod_save", {
      method: "POST",
      body: { checks },
    });
  },
};
