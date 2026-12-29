/**
 * invoice.service — CRUD y operaciones de facturas. Consume los controllers
 * Web_* (sesión + Bearer). Los verbos van por `op=` (el param `action` está
 * reservado por app.php para el routing).
 */
import { http } from "./http";

export interface InvoiceLine {
  id: number;
  tipo_record: string;
  descriz: string;
  descrizEN?: string | null;
  importo_netto: number;
  importo_iva: number;
  aliquota_iva: number | null;
  cod_iva: string | null;
}

export interface Invoice {
  id: number;
  numero: string | number;
  numero_alfanum?: string;
  data_fattura: string;
  /** Descripción y notas de cabecera (editables mientras la factura no esté transmitida). */
  descriz?: string | null;
  note?: string | null;
  /** Facturas de proveedor: extensión (sin punto) del fichero de la factura y del de detalle; vacío si no hay. */
  file_extension?: string | null;
  filed_extension?: string | null;
  tipo_fattura: string;
  cod_sdi_TD?: string;
  id_anagrafica: number;
  id_anagrafica_partn: number;
  importo_netto: number;
  importo_iva: number;
  valuta_sigla: string;
  stato_sdi: string;
  cliente?: { rag_soc?: string; pi_cf?: string; iso_paese?: string };
  /** Logo del partner emisor (data URI) para la cabecera. Null si no tiene. */
  partner_logo?: string | null;
  /** Idioma en que se emite la factura (idioma del partner): "IT" | "EN". */
  lingua_fattura?: string;
  dettagli?: InvoiceLine[];
  pagamenti?: unknown[];
  /** Notas de credito (TD04) emitidas sobre esta factura. Solo si esta factura NO es TD04. */
  note_credito?: InvoiceCreditNoteRef[];
  /** Factura original que esta nota de credito anula/reduce. Solo si esta factura ES TD04. */
  nota_credito_di?: number | null;
}

export interface InvoiceCreditNoteRef {
  id: number;
  numero: string | number;
  numero_alfanum?: string;
  data_fattura: string;
  importo_netto: number;
  importo_iva: number;
  stato_sdi: string;
}

export interface InvoiceListItem {
  id: number | string;
  numero: string | number;
  data_fattura: string;
  tipo_fattura: string;
  stato_sdi: string;
  importo_netto: number | string;
  importo_iva: number | string;
  valuta_sigla: string;
  id_anagrafica?: number | string;
  rag_soc?: string;
  /** Solo facturas recibidas: número externo del proveedor y control. */
  numero_alfanum?: string;
  controllo_stato?: string | null;
  /** Resumen de cobros/pagos de la factura. */
  pagos?: PaymentSummary | null;
  /** Agente comercial del cliente y margen % (paridad visual legacy fatt_list.php; solo emitidas). */
  id_agente?: number | null;
  agente_nombre?: string | null;
  costo_netto?: number | string | null;
  margine_pct?: number | null;
}

/**
 * Totales/desglose de un grupo (una divisa del resumen global, o una fila de
 * "por cliente"/"por agente"). Nunca se suman importes de divisas distintas
 * entre sí (paridad visual legacy fatt_list.php): cada grupo es de UNA sola
 * divisa, así que `summary` es una lista (una fila por divisa en juego), no
 * un único total.
 */
export interface InvoiceAggregateGroup {
  valuta_sigla: string;
  count: number;
  costo_netto: number;
  importo_netto: number;
  importo_iva: number;
  margine_pct: number | null;
  id_anagrafica?: number;
  rag_soc?: string;
  id_agente?: number | null;
  agente_nombre?: string | null;
}

export interface InvoiceListAggregates {
  summary?: InvoiceAggregateGroup[];
  by_client?: InvoiceAggregateGroup[];
  by_agent?: InvoiceAggregateGroup[];
}

export type PaymentSummaryStatus = "paid" | "pending" | "overdue" | "none";
export interface PaymentSummary {
  status: PaymentSummaryStatus;
  open_count?: number;
  closed_count?: number;
  pending_amount?: number | string;
  next_due?: string | null;
}

/** Una expedición facturable (fila del listado seleccionable). */
export interface BillableShipment {
  id: number | string;
  tipo: "express" | "cargo";
  data_sped0?: string;
  data_sped1?: string;
  carico: number;
  noiva_art9?: string;
  is_post?: boolean;
  awb?: string;
  rif?: string;
  colli?: number;
  peso?: number;
}

export interface InvoiceListFilters {
  data_da?: string;
  data_a?: string;
  numero?: string;
  stato_sdi?: string;
  tipo_fattura?: string;
  // Filtro por cliente (anagrafica). El backend (Invoice_Crud_Controller) lo
  // aplica sobre f.id_anagrafica; solo TMWE admin puede filtrar por cliente
  // arbitrario, el resto queda auto-scoped a su partner.
  id_anagrafica?: string;
  /** paid | pending | overdue (el servidor responde 400 con otro valor). */
  stato_pagamento?: string;
  /** Solo listado de recibidas (N, S, R) y búsqueda libre. */
  controllo_stato?: string;
  search?: string;
  page?: number;
  per_page?: number;
  sort?: string;
  sort_dir?: "ASC" | "DESC";
  /** "summary,by_client,by_agent" — paridad visual legacy fatt_list.php. */
  include?: string;
}

/**
 * Wrapper de respuesta del backend (Unified_Response_Trait):
 *   { success, data, pagination? }.
 * El http client (ofetch) devuelve el body completo sin desempaquetar.
 */
interface ApiEnvelope<T> {
  success: boolean;
  data: T;
  pagination?: {
    total: number;
    page: number;
    per_page: number;
    total_pages: number;
    has_next: boolean;
    has_previous: boolean;
  };
  aggregates?: InvoiceListAggregates;
  error?: string;
}

export interface ShipmentRecapRow {
  data: string;
  dest: string;
  citta: string;
  paese: string;
  colli: number;
  peso: string;
  costo: string;
  fuel: string;
  totale: string;
  awb?: string;
  sped_id?: string | number;
  rif?: string;
  note?: string;
}
export interface ShipmentRecapGroup {
  service_name: string;
  rows: ShipmentRecapRow[];
  tot_costo_fmt: string;
  tot_fuel_fmt: string;
  tot_fmt: string;
}

/** Query del listado: solo manda los filtros con valor. */
export function buildInvoiceListQuery(
  filters: InvoiceListFilters,
): URLSearchParams {
  const qs = new URLSearchParams();
  Object.entries(filters).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== "") qs.set(k, String(v));
  });
  return qs;
}

/** Por qué una expedición pedida no es facturable (campo `diagnostics` del backend). */
export type BillableDiagnosticCode =
  | "NOT_CONTROLLED"
  | "NOT_ACCEPTED"
  | "NOT_ACTIVE"
  | "ALREADY_INVOICED"
  | "ARCHIVED"
  | "NO_SHIP_DATE"
  | "NOT_FOUND";

export interface BillableDiagnostic {
  tipo: "express" | "cargo";
  id: number;
  code: BillableDiagnosticCode;
}

/** Cabecera editable de una factura emitida (whitelist del API: `USER_UPDATABLE_FIELDS_ACTIVE`). */
export interface InvoiceHeaderPatch {
  numero_alfanum?: string;
  data_fattura?: string;
  descriz?: string;
  note?: string;
}

/** Campos de una línea que el API acepta escribir (`Invoice_Detail_Model::ALLOWED_FIELDS`). */
export interface InvoiceLinePatch {
  descriz?: string;
  descrizEN?: string | null;
  importo_netto?: number;
  importo_iva?: number;
  aliquota_iva?: number | null;
  cod_iva?: string | null;
  note?: string | null;
}

export interface DateValidation {
  valid: boolean;
  message?: string;
}

export function buildValidateDateBody(id: number, dataFattura: string) {
  return { id, data_fattura: dataFattura };
}

export const invoiceService = {
  /** Detalle de una factura. */
  async getById(id: number, signal?: AbortSignal): Promise<Invoice> {
    const res = await http<ApiEnvelope<Invoice>>(
      `/api_invoices_crud?id=${id}`,
      { signal },
    );
    return res.data;
  },

  /** Riepilogo de expediciones de la factura, agrupado por servicio. */
  async shipmentRecap(
    id: number,
    signal?: AbortSignal,
  ): Promise<{
    services: ShipmentRecapGroup[];
    shipment_count: number;
    service_count: number;
  }> {
    const res = await http<
      ApiEnvelope<{
        services: ShipmentRecapGroup[];
        shipment_count: number;
        service_count: number;
      }>
    >(`/api_invoice_shipments?id=${id}`, { signal });
    return res.data;
  },

  /**
   * Listado paginado con filtros. El backend devuelve `data` (array) +
   * `pagination.total` — NO `items`/`total` planos.
   */
  async list(
    filters: InvoiceListFilters = {},
    signal?: AbortSignal,
  ): Promise<{
    items: InvoiceListItem[];
    total: number;
    aggregates?: InvoiceListAggregates;
  }> {
    const qs = buildInvoiceListQuery(filters);
    const res = await http<ApiEnvelope<InvoiceListItem[]>>(
      `/api_invoices_crud?${qs.toString()}`,
      { signal },
    );
    return {
      items: Array.isArray(res.data) ? res.data : [],
      total:
        res.pagination?.total ??
        (Array.isArray(res.data) ? res.data.length : 0),
      aggregates: res.aggregates,
    };
  },

  /** Recalcula totales/IVA desde las líneas. */
  recalculate(id: number) {
    return http(`/api_invoice_recalculate?op=recalculate`, {
      method: "POST",
      body: { id_fattura: id },
    });
  },

  /**
   * Campos de cabecera editables de una factura activa (whitelist del
   * backend: data_fattura, valuta_sigla, id_valuta, cambio_metodo,
   * elettronica, descriz, note, numero_alfanum — collaudo 13/11, item 10).
   * Por ahora solo se usa para numero_alfanum (identificador manual, p. ej.
   * "1938/A", que una nota de credito referencia despues).
   */
  async update(id: number, patch: InvoiceHeaderPatch): Promise<Invoice> {
    const res = await http<ApiEnvelope<Invoice>>(`/api_invoices_crud`, {
      method: "PATCH",
      body: { id, ...patch },
    });
    return res.data;
  },

  /** ¿Cabe esta fecha en la serie (año fiscal y orden cronológico)? Lo decide el servidor. */
  async validateDate(id: number, dataFattura: string): Promise<DateValidation> {
    const res = await http<ApiEnvelope<DateValidation>>(
      `/api_invoice_validate_date`,
      { method: "POST", body: buildValidateDateBody(id, dataFattura) },
    );
    return res.data;
  },

  /** Alta de una línea (el API pone el cliente de la factura y exige que siga siendo editable). */
  async addLine(
    idFattura: number,
    line: InvoiceLinePatch,
  ): Promise<InvoiceLine> {
    const res = await http<ApiEnvelope<InvoiceLine>>(`/api_invoice_details`, {
      method: "POST",
      body: { id_fattura: idFattura, tipo_record: "M", ...line },
    });
    return res.data;
  },

  async updateLine(id: number, patch: InvoiceLinePatch): Promise<InvoiceLine> {
    const res = await http<ApiEnvelope<InvoiceLine>>(`/api_invoice_details`, {
      method: "PUT",
      body: { id, ...patch },
    });
    return res.data;
  },

  async deleteLine(id: number): Promise<void> {
    await http(`/api_invoice_details?id=${id}`, { method: "DELETE" });
  },

  /**
   * Spedizioni facturables para un cliente (paso previo a generar batch).
   * El backend devuelve `{success, data:[{id_anagrafica, rag_soc, total,
   * shipment_count, shipments[]}]}` filtrado por el cliente.
   */
  billableShipments(
    id_anagrafica: number,
    params: Record<string, string> = {},
  ) {
    const qs = new URLSearchParams({
      id_anagrafica: String(id_anagrafica),
      ...params,
    });
    return http<{
      success: boolean;
      data?: Array<{
        id_anagrafica: number;
        rag_soc?: string;
        total?: number;
        shipment_count?: number;
        shipments?: BillableShipment[];
      }>;
      /** Solo si se pidió una expedición concreta y no es facturable. */
      diagnostics?: BillableDiagnostic[];
    }>(`/api_invoice_billable_shipments?${qs.toString()}`);
  },

  /**
   * Creación MANUAL atómica de una factura con sus líneas (DIV-11). El backend
   * (Invoice_Crud_Controller op=create) detecta `lines[]` y crea cabecera +
   * detalle + totales en una sola operación.
   */
  async createManual(body: {
    id_anagrafica: number;
    data_fattura: string;
    valuta_sigla?: string;
    tipo_fattura?: string;
    descriz?: string;
    lines: Array<{
      tipo_record?: string;
      descriz: string;
      descrizEN?: string;
      importo_netto: number;
      importo_iva: number;
      aliquota_iva?: number;
      cod_iva?: string;
    }>;
  }): Promise<Invoice> {
    const res = await http<ApiEnvelope<Invoice>>(
      `/api_invoices_crud?op=create`,
      {
        method: "POST",
        body,
      },
    );
    return res.data;
  },

  /**
   * Convierte a euros el importe en otra moneda de una factura de PROVEEDOR con la tasa de la fecha indicada y lo deja
   * como neto en euros (paridad `fatt_f_form_change.php`). Lanza 409 INVOICE_LOCKED si ya está transmitida.
   */
  async convertCurrency(body: Record<string, unknown>): Promise<{
    currency: string;
    eur_amount: number;
    rate: number;
    old_value: number;
    updated: boolean;
  }> {
    const res = await http<
      ApiEnvelope<{
        currency: string;
        eur_amount: number;
        rate: number;
        old_value: number;
        updated: boolean;
      }>
    >("/api_invoice_currency_convert", { method: "POST", body });
    return res.data;
  },

  /**
   * Creación de una factura PASIVA (proveedor) con su distribución de coste
   * (quotes, DIV-12) y el número EXTERNO del proveedor (numero_alfanum, DIV-13).
   * Backend: Supplier_Invoice_Controller op=create (register_supplier_invoice).
   */
  async createSupplier(body: {
    id_anagrafica: number;
    data_fattura: string;
    numero_alfanum?: string;
    importo_netto: number;
    importo_iva: number;
    valuta_sigla?: string;
    quotes?: Array<{
      anno: number;
      importo_netto: number;
      id_piano_conto: number;
    }>;
  }): Promise<Invoice> {
    const res = await http<ApiEnvelope<Invoice>>(
      `/api_supplier_invoices?op=create`,
      {
        method: "POST",
        body,
      },
    );
    return res.data;
  },

  /**
   * Generación batch de facturas desde spedizioni. El backend envuelve la
   * respuesta en `{success, data:{generated, errors, summary}}`.
   */
  async generateBatch(body: Record<string, unknown>): Promise<{
    generated: Array<{
      id_fattura?: number;
      numero?: string;
      importo_netto?: number;
    }>;
    errors: unknown[];
    skipped: unknown[];
    diagnostics: BillableDiagnostic[];
    summary?: { total_invoices?: number; total_errors?: number };
  }> {
    const res = await http<{
      success: boolean;
      data?: {
        generated?: Array<{
          id_fattura?: number;
          numero?: string;
          importo_netto?: number;
        }>;
        errors?: unknown[];
        skipped?: unknown[];
        diagnostics?: BillableDiagnostic[];
        summary?: { total_invoices?: number; total_errors?: number };
      };
    }>(`/api_invoice_generate?op=generate`, { method: "POST", body });
    return {
      generated: res.data?.generated ?? [],
      errors: res.data?.errors ?? [],
      skipped: res.data?.skipped ?? [],
      diagnostics: res.data?.diagnostics ?? [],
      summary: res.data?.summary,
    };
  },
};
