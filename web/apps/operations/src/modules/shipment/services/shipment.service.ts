import { http } from "./http";
import type {
  Shipment,
  ShipmentCrudResponse,
  ShipmentUpdateResponse,
} from "./shipment.types";

export interface LoadShipmentOptions {
  withPackages?: boolean;
  withSupplements?: boolean;
  withFiles?: boolean;
}

export interface SetFlagResult {
  success: boolean;
  error?: string;
  /** Archivar: ids archivados y los omitidos (controladas/anuladas) con su motivo. */
  applied?: number[];
  skipped?: Array<{ id: number; reason: string }>;
}

/**
 * Shipment CRUD wrapper around ajax_shipment_crud (Ajax_Shipment_Crud_Controller).
 *
 * GET  ?id=N&with_packages&with_supplements&with_files → full shipment payload
 * POST { item: {id, ...} } / { id, action:'delete' }
 */
export const shipmentService = {
  load(
    id: number,
    opts: LoadShipmentOptions = {},
  ): Promise<ShipmentCrudResponse> {
    return http<ShipmentCrudResponse>("/ajax_shipment_crud", {
      query: {
        id,
        with_packages: opts.withPackages ? "true" : undefined,
        with_supplements: opts.withSupplements ? "true" : undefined,
        with_files: opts.withFiles ? "true" : undefined,
      },
    });
  },

  update(
    id: number,
    patch: Partial<Shipment>,
  ): Promise<ShipmentUpdateResponse> {
    return http<ShipmentUpdateResponse>("/ajax_shipment_crud", {
      method: "POST",
      body: { item: { id, ...patch } },
    });
  },

  /**
   * Borrado logico (stato='O') de un envio individual. El backend rechaza con
   * `DELETE_NOT_ALLOWED` (y el motivo exacto, en `error`) si esta facturado, ya
   * tiene AWB enviado al courier, o ya fue entregado — ver can_delete_shipment.
   */
  delete(id: number): Promise<{
    success: boolean;
    error?: string;
    data?: { deleted: boolean; id: number };
  }> {
    return http("/ajax_shipment_crud", {
      method: "POST",
      body: { action: "delete", id },
    });
  },

  /**
   * Anula en el courier recogida y envio (api_shipment_cancel). data.status: 'cancelled' | 'local_only' (el courier
   * no permite anular el envio: AWB archivado solo en el ERP); data.pickup: 'none' | 'cancelled' | 'not_supported'.
   * Los fallos llegan como 422 con codigo CANCEL_BLOCKED_BY_PICKUP | CANCEL_FAILED_PICKUP_CANCELLED | CANCEL_FAILED.
   */
  cancel(id: number): Promise<{
    success: boolean;
    error?: string;
    data?: {
      status?: "cancelled" | "local_only";
      pickup?: "none" | "cancelled" | "not_supported";
    };
  }> {
    return http("/api_shipment_cancel", {
      method: "POST",
      body: { shipment_id: id },
    });
  },

  setArchiviata(id: number, _value: "S" | "N"): Promise<SetFlagResult> {
    return http<SetFlagResult>("/api_shipment_archive", {
      method: "POST",
      body: { id: [id] }, // el backend solo marca (S); `value` no existe en el contrato
    });
  },

  setControllata(id: number, _value: "S" | "N" | "O"): Promise<SetFlagResult> {
    return http<SetFlagResult>("/api_shipment_review", {
      method: "POST",
      body: { id: [id] }, // el backend solo marca (S); `value` no existe en el contrato
    });
  },

  setPrivate(id: number, _value: "S" | "N"): Promise<SetFlagResult> {
    return http<SetFlagResult>("/api_shipment_private", {
      method: "POST",
      body: { id: [id] }, // el backend solo marca (S); `value` no existe en el contrato
    });
  },

  /**
   * Launch tracking for one shipment on demand, from the list row. Synchronous
   * and persisting (the admin single track updates consegna_stato, sends the
   * delivery email, opens giacenza and records awb_reso_tnt). Returns
   * processed>0 when the courier answered.
   */
  launchTracking(
    id: number,
  ): Promise<{ success: boolean; processed?: number; error?: string }> {
    return http<{ success: boolean; processed?: number; error?: string }>(
      "/admin_tracking_api",
      {
        method: "POST",
        body: { action: "single", shipment_id: id },
      },
    );
  },

  /**
   * Launch tracking for several selected shipments at once. Enqueues a
   * background job (does NOT block FPM) and returns its id; the tracking runs
   * off-request and persists like the cron. Same admin endpoint, action
   * "batch_ids".
   */
  bulkTracking(ids: number[]): Promise<{
    success: boolean;
    queued?: boolean;
    job_id?: number;
    error?: string;
  }> {
    return http<{
      success: boolean;
      queued?: boolean;
      job_id?: number;
      error?: string;
    }>("/admin_tracking_api", {
      method: "POST",
      body: { action: "batch_ids", shipment_ids: ids },
    });
  },

  /**
   * Crea una express vinculada al cargo. El API devuelve el id en
   * `data.shipment_id` (antes en la raíz): se normaliza y el éxito exige id > 0.
   */
  async fromCargo(
    cargo_id: number,
    tpc: "P" | "D" | "H" | "Q",
  ): Promise<{ success: boolean; shipment_id: number; error?: string }> {
    const r = await http<{
      success?: boolean;
      data?: { shipment_id?: number | string | null } | null;
      shipment_id?: number | string | null;
      error?: unknown;
    }>("/ajax_shipment_from_cargo", {
      method: "POST",
      body: { cargo_id, tpc },
    });
    const n = Number(r?.data?.shipment_id ?? r?.shipment_id ?? 0);
    const id = Number.isFinite(n) && n > 0 ? Math.trunc(n) : 0;
    const success = r?.success === true && id > 0;
    return {
      success,
      shipment_id: id,
      error: success || typeof r?.error !== "string" ? undefined : r.error,
    };
  },

  /**
   * Bulk operations. The legacy controllers accept `id` as an array and use
   * the `id[instring]` DB operator under the hood (see Abstract_Spedizioni::set_*).
   * Single-shipment helpers above use `shipment_id` for compat with their own
   * controllers — DO NOT consolidate, they hit different endpoints.
   */
  bulkArchive(ids: number[]): Promise<SetFlagResult> {
    return http<SetFlagResult>("/api_shipment_archive", {
      method: "POST",
      body: { id: ids },
    });
  },

  /**
   * Borrado logico por lote (`op: "delete"` de api_shipment_bulk, stato='O'; nada se destruye). Normal: lo que la
   * guarda de negocio bloquea (facturado, AWB enviado, entregado) se omite y vuelve en `skipped` con el motivo.
   * Con `force` (solo personal TMWE, el API lo exige y pide `reason`) se salta esa guarda y lo saltado vuelve en
   * `forced` con lo que la guarda habria dicho.
   */
  bulkDelete(
    ids: number[],
    opts?: { force?: boolean; reason?: string },
  ): Promise<SetFlagResult> {
    return http<SetFlagResult>("/api_shipment_bulk", {
      method: "POST",
      body: opts?.force
        ? { id: ids, op: "delete", force: 1, reason: opts.reason ?? "" }
        : { id: ids, op: "delete" },
    });
  },

  /**
   * Anade el MISMO suplemento a un lote de expediciones (`op: "add_supplement"`
   * de api_shipment_bulk). Sin `fixPriceC`/`fixPriceF`, cada fila calcula su
   * propio importe por listino (igual que el alta individual); con ellos, se
   * fuerza el mismo importe en todo el lote. `delta`: 'N' (cliente, factura) o
   * 'S' (proveedor). Omitidas por guarda de negocio (facturada) devueltas en
   * `skipped` con el motivo, sin via de "forzar".
   */
  bulkAddSupplement(
    ids: number[],
    supplementId: number,
    delta: "N" | "S" = "N",
    fixPriceC?: number,
    fixPriceF?: number,
  ): Promise<SetFlagResult> {
    return http<SetFlagResult>("/api_shipment_bulk", {
      method: "POST",
      body: {
        id: ids,
        op: "add_supplement",
        supplement_id: supplementId,
        delta,
        fix_priceC: fixPriceC,
        fix_priceF: fixPriceF,
      },
    });
  },

  bulkControl(ids: number[]): Promise<SetFlagResult> {
    return http<SetFlagResult>("/api_shipment_review", {
      method: "POST",
      body: { id: ids },
    });
  },

  /**
   * Estado de entrega por lote («Marcar salida» 2, «en tránsito» 3, «entregada» 7), como el legado.
   * El API comprueba que TODOS los ids son del usuario (403 si uno no lo es, sin tocar nada) y devuelve
   * `skipped` con motivo para lo que no admite el cambio por su estado.
   */
  bulkDelivery(ids: number[], code: "2" | "3" | "7"): Promise<SetFlagResult> {
    return http<SetFlagResult>("/api_shipment_bulk", {
      method: "POST",
      body: { id: ids, op: "delivery", code },
    });
  },

  /** Estado de la recogida del fornitore por lote (`presa_stato` N/W/C/E/F). Mismo todo-o-nada. */
  bulkPickup(
    ids: number[],
    state: "N" | "W" | "C" | "E" | "F",
  ): Promise<SetFlagResult> {
    return http<SetFlagResult>("/api_shipment_bulk", {
      method: "POST",
      body: { id: ids, op: "pickup", state },
    });
  },

  /**
   * Cobro de contrassegno por lote. Lo escribe el API (`api_cod_reconciliation`): conserva la fecha de
   * cobro ya existente o pone hoy en el servidor; el SPA nunca escribe `contras_incasso` a mano.
   * Estados: C cobrado · B transferencia · CLC anulado.
   */
  bulkCod(ids: number[], state: "C" | "B" | "CLC"): Promise<SetFlagResult> {
    return http<SetFlagResult>("/api_cod_reconciliation", {
      method: "POST",
      body: { action: "reconcile", shipment_ids: ids, state },
    });
  },
};

// ────────────────────────────────────────────────────────────
// Listing (paginated)
// Route: api_courier_shipments (Web_Shipments_List_Controller, hybrid auth)
// Backed by Shipments_List_Request_Handler with response_format='api'.
// ────────────────────────────────────────────────────────────

export interface ShipmentListRow {
  /** Cliente autoregistrado (etiqueta «SR»). Solo personal y partners. */
  self_registration?: import("@shared/listing/selfRegistered").SelfRegistrationMark;
  id: number;
  awb: string;
  cliente: string;
  /** Id de la anagrafica del cliente — se filtra por él (indexado) en vez de
   *  por el nombre vía `search`, que hace LIKE sobre 3 tablas. */
  id_cliente: number | null;
  servizio: string;
  /** `sp.id_servizio`; 0 = sin servicio asignado. Filtra el clic en el nombre. */
  service_id?: number;
  origin: {
    name: string;
    city: string;
    country: string;
  };
  destination: {
    name: string;
    city: string;
    country: string;
  };
  dates: {
    created: string | null;
    shipped: string | null;
    carrier: string | null;
    delivered: string | null;
  };
  weight: {
    real: number;
    charged: number;
  };
  packages: number;
  status: {
    code: string;
    label: string;
    color: string;
  };
  /** Coste y transportista del proveedor: el API no los manda a un cliente final. */
  cost?: {
    amount: number;
    converted: number;
  };
  supplier?: { id: number; name: string };
  note?: string;
  note_operative?: string;
  pickup?: { stato: string; numero: string; note: string };
  cod: {
    amount: number;
    collected: string;
  };
  days_in_transit: number | null;
  /** El API la marca incompleta: le faltan datos para poder facturarla (y no se puede marcar como controlada). */
  incomplete?: boolean;
  /** Códigos de los datos que faltan (`weight`, `supplier`, `dest_country`…); vacío si está completa. */
  missing?: string[];
}

export interface ShipmentListResponse {
  data: ShipmentListRow[];
  pagination: {
    page: number;
    per_page: number;
    total: number;
    total_pages: number;
  };
  filters: Record<string, unknown>;
  meta: {
    type: string;
    currency: string;
    query_mode: string;
    query_time_ms?: number;
  };
  error?: boolean | string;
  message?: string;
}

/**
 * Filters accepted by Shipments_List_Controller (60+ filters in 6 tabs).
 * Subset of common ones is exposed here; all controller params are passed through.
 */
export interface ShipmentListQuery {
  page?: number;
  per_page?: number;
  /**
   * Listing macro type OR home-tile KPI key. The backend handler
   * (`Shipments_List_Request_Handler::build_filters_from_params`) accepts
   * the four macro categories plus every legacy preset
   * (`preseint`, `dacontr`, `badaddr`, …); the front-end no longer
   * pre-validates these to a closed union — see
   * `shipment_list.store.normalisedType` for the runtime allowlist.
   */
  type?: string;
  tiz?: string;
  // Mirrors backend whitelist Shipments_List_Request_Handler::ALLOWED_SORT_FIELDS.
  sort?:
    | "sp.data_sped0"
    | "sp.data_sped1"
    | "sp.data_corriere"
    | "sp.consegna_data"
    | "sp.AWB_forn"
    | "sp.id"
    | "sp.colli"
    | "sp.peso"
    | "sp.peso_tassato"
    | "sp.peso_reale"
    | "sp.id_fornitore"
    | "sp.id_servizio"
    | "sp.consegna_stato"
    | "sp.controllata"
    | "ang.rag_soc"
    | "spi.id_paese_iso"
    | "spi2.id_paese_iso";
  sort_dir?: "ASC" | "DESC";
  search?: string;
  currency?: string;
  view_mode?: "b2b" | "erp";

  // TAB 1: BÁSICOS
  id?: number;
  AWB_forn?: string;
  peso_tassato?: string;
  id_cliente?: number;
  id_sede?: number;
  RIF_cliente?: string;
  id_servizio?: number;
  id_fornitore?: number;
  note?: string;
  cod_cli_forn?: string;
  of_partn?: string;
  opz_par_doc?: string;
  /** W1.D1 — exact match on chargeable weight (legacy parity). */
  peso_tassax?: number | string;
  /** '1' = only shipments having unread chat messages. */
  chat_unread?: "1";
  /** Tramos de cargo; sin valor, solo courier puros. */
  cargo_leg?: "pickup" | "delivery";
  /** S = solo incompletas (faltan datos para facturar); N = solo completas. Sin valor no filtra. */
  incomplete?: "S" | "N";
  /** Weight range (kg). */
  peso_da?: number | string;
  peso_a?: number | string;
  date_field?: "data_sped0" | "data_sped1" | "data_corriere" | "consegna_data";
  date_from?: string;
  date_to?: string;

  // TAB 2: UBICACIÓN
  location_type?: string;
  country_iso?: string;
  city?: string;
  location_name?: string;
  cap?: string;

  // TAB 3: IMPORTES
  amount_field?: string;
  amount_from?: number;
  amount_to?: number;

  // TAB 4: ESTADOS
  consegna_stato?: string;
  presa_stato?: string;
  controllata?: "S" | "N" | "O";
  consegna_firma?: "S" | "N";
  stato_giac?: string;
  stato_crm?: string;
  archiviata?: "S" | "N";
  pesate?: string;
  colli_multipli?: string;

  // TAB 5: DOCUMENTOS
  id_fattura_a?: number;
  controllo_fatt?: string;
  checkforn?: string;
  postfatt?: string;
  DDT_pronto?: string;
  DDT_cliente?: string;
  matricola?: string;

  // TAB 6: OPCIONES
  // Backend (Shipments_List_Request_Handler) accepts strictly 'S'.
  has_contrassegno?: "S";
  has_assicurazione?: "S";
  presa_tipo?: string;
  presa_fornitore?: string;
  acc_aree_remote?: string;
  acc_fuori_misura?: string;
  costo_daverif?: string;
  suppl_attivi?: string;
}

export const shipmentListService = {
  fetch(
    q: ShipmentListQuery = {},
    opts: { signal?: AbortSignal } = {},
  ): Promise<ShipmentListResponse> {
    return http<ShipmentListResponse>("/api_courier_shipments", {
      query: q as Record<string, unknown>,
      signal: opts.signal,
    });
  },
};

// ────────────────────────────────────────────────────────────
// Owner reassignment
// Route: api_shipment_owner_options (Web_Shipment_Owner_Options_Controller, hybrid auth)
// Mirrors cargo.service.ts ownerService — see Cargo_Owner_Options_Controller.
// ────────────────────────────────────────────────────────────

/** One assignable owner user (partner-scoped). */
/** Rótulo legible del propietario actual (nombre; empresa si no es de la misma empresa). */
export interface OwnerInfo {
  id: number;
  label: string;
  company: string;
  /** true = `label` es el nombre de la persona; false = es la empresa. */
  exact: boolean;
}

export interface OwnerOption {
  id: number;
  name: string;
  email: string;
  login: string;
}

/**
 * Owner reassignment — lists the users (contatti) of the shipment's owning
 * partner that can be set as `owner_user`. Hybrid-auth web wrapper of
 * api_shipment_owner_options. The actual write goes through the normal
 * shipment PATCH ({ owner_user }) via shipmentService.update, audited
 * server-side via Log_Modifiche and subject to READONLY_FIELDS_INVOICED.
 */
export const ownerService = {
  async options(shipment_id: number): Promise<{
    options: OwnerOption[];
    current_owner: number;
    current_owner_info: OwnerInfo | null;
  }> {
    const res = await http<{
      success: boolean;
      data?: {
        options: OwnerOption[];
        current_owner: number;
        current_owner_info?: OwnerInfo | null;
      };
    }>("/api_shipment_owner_options", { query: { shipment_id } });
    return {
      options: res?.data?.options ?? [],
      current_owner: Number(res?.data?.current_owner ?? 0),
      current_owner_info: res?.data?.current_owner_info ?? null,
    };
  },
};
