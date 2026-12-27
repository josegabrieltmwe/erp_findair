/**
 * Labels & LDV REST client — uses **only `ajax_*` endpoints**.
 *
 * The constraint matters: the SPA must not hit `controller/html/*` or
 * `controller/api/*` directly for printing. Every call below routes through
 * an `ajax_*` controller in `controller/ajax/`.
 *
 * Available ajax endpoints relevant to LDV / labels:
 *   - ajax_get_label_courier_shipment  → metadata (list of labels + per-item urls)
 *   - ajax_get_label_file              → single label image/PDF binary
 *   - ajax_get_label_auxiliar_file     → auxiliary doc (CI, hazmat…) binary
 *   - ajax_validate_before_ldv         → pre-print validation
 *   - ajax_send_ldv_to_mittente        → email the LDV PDF to the sender
 *   - ajax_generate_proforma_file      → generate proforma PDF (separate file)
 *
 * Note: there is **no ajax endpoint that streams the internal TMWE House
 * Waybill (HVB) as HTML/PDF for printing**. The legacy `ldv_print` lives in
 * `controller/html/pdf/` and is forbidden by the current policy. For the
 * House Waybill the SPA can only:
 *   (a) trigger `ajax_send_ldv_to_mittente` to email it, or
 *   (b) inspect the underlying label metadata via `ajax_get_label_*`.
 */
import { http } from "./http";
import { awaitQueued } from "@shared/async/awaitQueued";
import { tmweBundleUrl as buildTmweBundleUrl } from "../labels/labelUrls";
import type { FetchOptions } from "ofetch";

export interface ValidationIssue {
  category: string;
  field_id?: string;
  severity: "error" | "warning";
  message: string;
  /** Codigo estable para traducir el aviso (`errors.api.<code>`), p. ej. COURIER_PACKAGE_OVERWEIGHT. */
  code?: string;
  /** Datos del aviso para el texto traducido (bulto, peso, limite...). */
  params?: Record<string, unknown>;
}

export interface ValidateBeforeLdvResponse {
  success: boolean;
  can_proceed?: boolean;
  errors?: ValidationIssue[];
  warnings?: ValidationIssue[];
  error?: string;
}

/** One label or auxiliary doc as returned by `ajax_get_label_courier_shipment`. */
export interface CourierLabelItem {
  /** True for an actual label; false for an auxiliary doc (CI, hazmat, etc.) */
  is_label: boolean;
  /** Package sequence number this label belongs to. */
  package: number;
  /** Auxiliary index (1-based) when `is_label === false`. */
  auxiliar_number?: number;
  /** File extension hint: 'pdf', 'png', 'jpg', etc. */
  ext?: string;
  /** Stable URL of the binary content (PDF/PNG). May be served by an `api/`
   *  controller — the SPA only opens it in a new tab, doesn't call it from JS. */
  url?: string;
  /** Optional HTML preview wrapper URL (legacy `print_print_label_*`). */
  print_url?: string;
  /** Tracking del bulto y de la expedición (los trae el manifiesto de etiquetas). */
  package_tracking?: string | null;
  master_tracking?: string | null;
  /** Human-readable label description (courier name, package qty…). */
  description?: string;
  /** Rotation hint from the courier client: `false` = already upright,
   *  `true` / `'inverse'` = the label is landscape and must be turned 90° to
   *  read vertically (UPS = 'inverse', FedEx = true). */
  rotate?: boolean | string;
  [k: string]: unknown;
}

export interface CourierLabelMetadata {
  success: boolean;
  labels?: CourierLabelItem[];
  /** Single URL that prints all labels concatenated (legacy print-all). */
  print_all?: string;
  error?: string;
  /** El API manda una lista de {message} o un objeto {label, code}; usar courierLabelError(). */
  errors?: unknown;
}

export interface SendLdvToMittenteResponse {
  success: boolean;
  sent_to?: string;
  sent_at?: string;
  error?: string;
}

/** One LDV label as returned by `ajax_tmwe_label`. */
export interface TmweLabelItem {
  package_number: number;
  format: "jpg" | "pdf" | string;
  base64: string;
  master_tracking?: string | null;
  package_tracking?: string | null;
  is_label?: boolean;
  is_image?: boolean;
}

export interface TmweLabelResponse {
  success: boolean;
  metadata?: {
    provider?: string;
    master_tracking_number?: string;
    timestamp?: string;
    execution_time_ms?: number;
    driver_name?: string;
    delivery_round?: string;
  };
  shipment?: {
    shipment_id: number;
    master_tracking_number: string;
    /** Bultos incluidos en ESTA respuesta (1 si se pidió `package_number`). */
    packages_count: number;
    /** Total de bultos de la expedición, independiente de `package_number`. */
    total_packages?: number;
    driver_name?: string;
    delivery_round?: string;
    labels: TmweLabelItem[];
  };
  error?: { message: string; code?: string } | string;
}

/** Respuesta de `full_shipment_label_generator`. */
export interface CourierLabelResult {
  success: boolean;
  data?: {
    shipment_id: number;
    label_type: "tmwe" | "courier";
    decision_reason?: string;
    courier?: string;
    master_tracking_number: string | null;
    labels: Array<{
      package_number: number;
      master_tracking?: string;
      package_tracking?: string;
      format: string;
      content?: string;
      base64?: string;
    }>;
    packages_count: number;
    execution_time_ms?: number;
    fornitore_selected?: boolean;
    /** Contacto ausente completado con la sede, el partner o TMWE (no bloquea). */
    contact_fallbacks?: Array<{
      code: string;
      side: "origin" | "destination";
      source: "sede" | "partner" | "tmwe" | "none";
      source_name?: string;
      value?: string;
    }>;
    /** Datos que el fornitore va a rechazar (validacion previa del API en modo aviso); no bloquean. */
    requirements_warnings?: RequirementIssue[];
  };
  error?: string | { message: string; code?: string };
}

/** Incidencia de la validacion por fornitore del API (`REQ_*`), traducible por `errors.api.<code>`. */
export interface RequirementIssue {
  code: string;
  severity: "error" | "warning";
  side: "origin" | "destination" | "shipment";
  field: string;
  message: string;
  params?: Record<string, unknown>;
}

export const labelsService = {
  /**
   * `api_label_tmwe_bundle` — todas las LDV internas de la expedición en un
   * solo binario, generado server-side (bundle=pdf: una etiqueta por página;
   * bundle=zip: una JPG por bulto). Mismo endpoint que usa cargo.
   */
  tmweBundleUrl(
    shipment_id: number,
    bundle: "pdf" | "zip",
    opts: { packages?: number[] | null; inline?: boolean } = {},
  ): string {
    const base =
      (typeof window !== "undefined" && window.__TMWE_SHIPMENT__?.basePath) ||
      "/bff/v1";
    return buildTmweBundleUrl(
      base,
      shipment_id,
      { packages: opts.packages ?? null, format: bundle },
      opts.inline,
    );
  },

  /** `ajax_validate_before_ldv` — pre-flight check before printing. */
  validate(shipment_id: number): Promise<ValidateBeforeLdvResponse> {
    return http<ValidateBeforeLdvResponse>("/ajax_validate_before_ldv", {
      query: { shipment_id },
    });
  },

  /**
   * `ajax_get_label_courier_shipment` — list of available courier labels
   * + auxiliary docs for the shipment. Each item carries its own `url`
   * (the binary) and `print_url` (the HTML preview wrapper) — the SPA
   * just opens those in a new tab; it never POSTs to them from JS so the
   * "ajax-only" rule is honoured (we only *consume* the metadata).
   */
  getCourierLabels(shipment_id: number): Promise<CourierLabelMetadata> {
    return http<CourierLabelMetadata>("/get_label_courier_shipment", {
      query: { shipment_id },
    });
  },

  /**
   * `ajax_send_ldv_to_mittente` — email the LDV travel-document PDF to the
   * shipment's sender. Replaces the legacy `spedy_ldv_mitt.php` call.
   */
  sendLdvToMittente(shipment_id: number): Promise<SendLdvToMittenteResponse> {
    // Solo POST en backend y BFF (con GET: 405). Mismo contrato que ldv.service.ts.
    return http<SendLdvToMittenteResponse>("/api_send_ldv_to_mittente_compat", {
      method: "POST",
      body: { shipment_id },
    });
  },

  /**
   * `ajax_tmwe_label` — generate the internal TMWE House Waybill (LDV) and
   * return it base64-encoded inside JSON. The SPA can then render it via
   * `data:` URI (image) or `URL.createObjectURL` (PDF blob).
   *
   * The backend wraps `TMWE_Label_Generator` (RabbitMQ image pipeline), so
   * the first call takes ~3-5s (Chromium headless render). Subsequent calls
   * hit the on-disk persistence cache populated by `Label_Persistence_Service`.
   */
  tmweLabel(
    shipment_id: number,
    opts: {
      output_format?: "image" | "pdf";
      package_number?: number;
    } = {},
  ): Promise<TmweLabelResponse> {
    // Con Bearer el contrato es POST con `options` anidado (no query plana).
    const options: Record<string, string | number> = {};
    if (opts.output_format) options.output_format = opts.output_format;
    if (opts.package_number != null)
      options.package_number = opts.package_number;
    return http<TmweLabelResponse>("/tmwe_label", {
      method: "POST",
      body: { shipment_id, options },
    });
  },

  /**
   * `full_shipment_label_generator` — generate the real courier AWB (DHL,
   * UPS, FedEx, TNT, MyTNT) by publishing a RabbitMQ RPC message and
   * persisting the response into `spedizioni.AWB_forn` + per-collo labels.
   *
   * The endpoint already exists in `controller/web/courier/shipment/`
   * (`Web_Full_Shipment_Label_Generator_Controller`) and accepts session
   * cookies via the hybrid auth override. No new ajax wrapper is needed —
   * we just POST to it from the SPA.
   *
   * **WARNING**: this triggers a real booking with the courier — each call
   * generates an AWB that the courier bills. Always require an explicit
   * confirmation from the operator before invoking, and pass
   * `options.use_testing=true` when running outside production.
   *
   * Server-side persistence side-effects:
   *   - spedizioni.AWB_forn ← courier-issued tracking number
   *   - spedizioni.AWB_id_forn ← fornitore id (3=DHL, 5=FedEx, 7=UPS, 8107=TNT)
   *   - spedizioni.data_corriere ← today (hard-coded in Label_Persistence_Trait:218)
   *   - spedizioni_colli.AWB_forn ← per-package tracking
   *   - spedizioni_colli.ldv_stampata ← 'S'
   *   - /var/erplogs/ ← label files (jpg/pdf/gif)
   *
   * Date sent to the carrier: `spedizioni.data_sped0`, sanitised by
   * `validate_and_adjust_shipment_date()` (empty/invalid/past → tomorrow).
   */
  async generateCourierLabel(
    shipment_id: number,
    opts: {
      force_courier?: boolean;
      use_testing?: boolean;
      convert_to_jpg?: boolean;
      auto_select_fornitore?: boolean;
    } = {},
  ): Promise<CourierLabelResult> {
    const call = (request_id?: number) =>
      http<CourierLabelResult>("/full_shipment_label_generator", {
        method: "POST",
        // El fallo se pinta dentro del dialogo de la AWB (useAwbGeneration): sin toast global duplicado.
        inlineErrors: true,
        body: {
          shipment_id,
          options: {
            force_courier: opts.force_courier ?? true,
            use_testing: opts.use_testing ?? false,
            convert_to_jpg: opts.convert_to_jpg ?? true,
            auto_select_fornitore: opts.auto_select_fornitore ?? false,
            // Sondeo: la reserva sigue en el demonio del API; con su id se pide el resultado (o se reimprime lo guardado).
            ...(request_id ? { request_id } : {}),
          },
        },
        // `inlineErrors` lo lee el cliente http compartido (onResponseError); ofetch no lo tipa.
      } as FetchOptions<"json">);
    // Si el API aun no tiene la etiqueta responde `data.status = waiting` y se sondea hasta 5 minutos.
    return awaitQueued(await call(), (id) => call(id), 300_000);
  },
};
