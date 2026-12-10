/**
 * «Crear presas» por lotes (sin Vue ni red). Equivale al botón CreaPrese del legado (cola presefornN): para cada
 * envío genera la etiqueta del courier (`full_shipment_label_generator`) y el API reserva la recogida justo después.
 *
 * Reglas de seguridad (cada llamada puede consumir el servicio del proveedor):
 *  - UNO A UNO, en orden; nunca en paralelo.
 *  - Un error no detiene el lote, pero NUNCA se reintenta solo: un reintento podría duplicar una reserva.
 *  - Solo se puede reintentar a mano un fallo previo a la etiqueta (sin AWB); si ya hay etiqueta se reintenta
 *    con la ficha del envío, no desde aquí.
 *  - Cancelar para tras el envío en curso.
 */

export type PreseState =
  | "pending"
  | "running"
  | "created" // etiqueta + recogida reservada
  | "label_no_pickup" // etiqueta sin reserva de recogida confirmada
  | "already" // el envío ya tenía etiqueta (409 / reimpresión)
  | "error"
  | "excluded"
  | "cancelled";

export type PreseExcludeReason =
  | "NO_SUPPLIER_PICKUP"
  | "PICKUP_NOT_NEW"
  | "HAS_AWB";

export interface PreseCandidate {
  id: number;
  /** AWB del proveedor ya asignada (`row.awb`). */
  awb?: string | null;
  presa_fornitore?: string | null;
  presa_stato?: string | null;
}

export interface PreseRow {
  id: number;
  state: PreseState;
  /** Motivo de exclusión o código de error / de recogida fallida. */
  reason?: string;
  /** Texto del servidor/ traducido cuando hay un error o una recogida fallida. */
  message?: string;
  tracking?: string;
  pickupCode?: string;
  /** Hay etiqueta (AWB) emitida: no se puede reintentar desde el lote. */
  hasLabel: boolean;
}

/** Elegibilidad según los datos de la fila; lo que la fila no trae (undefined/null) lo decide el API. */
export function excludeReason(c: PreseCandidate): PreseExcludeReason | null {
  if (
    c.presa_fornitore != null &&
    c.presa_fornitore !== "" &&
    c.presa_fornitore !== "S"
  )
    return "NO_SUPPLIER_PICKUP";
  if (c.presa_stato != null && c.presa_stato !== "" && c.presa_stato !== "N")
    return "PICKUP_NOT_NEW";
  if (typeof c.awb === "string" && c.awb.trim() !== "") return "HAS_AWB";
  return null;
}

export function buildRows(candidates: PreseCandidate[]): PreseRow[] {
  const seen = new Set<number>();
  const rows: PreseRow[] = [];
  for (const c of candidates) {
    if (!(c.id > 0) || seen.has(c.id)) continue;
    seen.add(c.id);
    const why = excludeReason(c);
    rows.push(
      why
        ? {
            id: c.id,
            state: "excluded",
            reason: why,
            hasLabel: why === "HAS_AWB",
          }
        : { id: c.id, state: "pending", hasLabel: false },
    );
  }
  return rows;
}

export const runnable = (rows: PreseRow[]): PreseRow[] =>
  rows.filter((r) => r.state === "pending");

/** Respuesta de `full_shipment_label_generator` (lo que se lee de ella). */
export interface LabelResponse {
  success?: boolean;
  data?: {
    label_type?: string;
    master_tracking_number?: string | null;
    pickup_reservation?: {
      attempted?: boolean;
      success?: boolean;
      pickup_code?: string | null;
      error?: string;
    } | null;
  };
}

export interface Outcome {
  state: Exclude<PreseState, "pending" | "running" | "excluded" | "cancelled">;
  reason?: string;
  message?: string;
  tracking?: string;
  pickupCode?: string;
  hasLabel: boolean;
}

/** Clasifica una respuesta 2xx. Sin `pickup_reservation`: el courier la incluye en su alta o ya estaba reservada. */
export function classifyResponse(res: LabelResponse): Outcome {
  if (
    !res ||
    res.success === false ||
    !res.data ||
    !res.data.master_tracking_number
  ) {
    // 200 sin AWB: el courier no contestó o no produjo etiqueta; no hay etiqueta que proteger.
    return { state: "error", reason: "NO_LABEL", hasLabel: false };
  }
  const tracking = res.data.master_tracking_number;
  const p = res.data.pickup_reservation;
  if (p && p.attempted && p.success) {
    return {
      state: "created",
      tracking,
      pickupCode: p.pickup_code ?? undefined,
      hasLabel: true,
    };
  }
  if (p && p.attempted && !p.success) {
    return {
      state: "label_no_pickup",
      reason: "PICKUP_FAILED",
      message: p.error,
      tracking,
      hasLabel: true,
    };
  }
  return {
    state: "label_no_pickup",
    reason: "PICKUP_UNCONFIRMED",
    tracking,
    hasLabel: true,
  };
}

export interface FailureInfo {
  status?: number;
  code?: string | null;
  message?: string;
}

/** 409 LABEL_ALREADY_GENERATED = ya había AWB (nunca se reservó otra vez). El resto es un error sin etiqueta. */
export function classifyFailure(f: FailureInfo): Outcome {
  if (f.status === 409 || f.code === "LABEL_ALREADY_GENERATED") {
    return {
      state: "already",
      reason: f.code ?? "LABEL_ALREADY_GENERATED",
      message: f.message,
      hasLabel: true,
    };
  }
  return {
    state: "error",
    reason: f.code ?? (f.status ? `HTTP_${f.status}` : "ERROR"),
    message: f.message,
    hasLabel: false,
  };
}

/** Solo un fallo previo a la etiqueta se puede relanzar desde el lote. */
export const canRetry = (r: PreseRow): boolean =>
  r.state === "error" && !r.hasLabel;

/** Ids cuya presa quedó creada: los únicos a los que se ofrece enviar la etiqueta al remitente. */
export const idsForSender = (rows: PreseRow[]): number[] =>
  rows.filter((r) => r.state === "created").map((r) => r.id);

export interface Summary {
  created: number;
  labelNoPickup: number;
  already: number;
  errors: number;
  excluded: number;
  cancelled: number;
}

export function summarize(rows: PreseRow[]): Summary {
  const n = (s: PreseState): number => rows.filter((r) => r.state === s).length;
  return {
    created: n("created"),
    labelNoPickup: n("label_no_pickup"),
    already: n("already"),
    errors: n("error"),
    excluded: n("excluded"),
    cancelled: n("cancelled"),
  };
}

export interface RunDeps {
  /** Llama al API para UN envío; lanza si falla. */
  generate: (id: number) => Promise<LabelResponse>;
  /** Convierte la excepción en datos legibles (código/estado/mensaje traducido). */
  describeError: (e: unknown) => FailureInfo;
  shouldCancel: () => boolean;
  onUpdate: (row: PreseRow) => void;
}

/** Procesa los ids en orden y de uno en uno. Un error no corta; cancelar marca el resto como `cancelled`. */
export async function runSequential(
  rows: PreseRow[],
  deps: RunDeps,
): Promise<void> {
  const todo = runnable(rows);
  for (const row of todo) {
    if (deps.shouldCancel()) {
      row.state = "cancelled";
      deps.onUpdate(row);
      continue;
    }
    await runOne(row, deps);
  }
}

/** Un solo envío (también el reintento manual de una fila fallida sin etiqueta). */
export async function runOne(row: PreseRow, deps: RunDeps): Promise<void> {
  row.state = "running";
  row.reason = undefined;
  row.message = undefined;
  deps.onUpdate(row);
  let outcome: Outcome;
  try {
    outcome = classifyResponse(await deps.generate(row.id));
  } catch (e) {
    outcome = classifyFailure(deps.describeError(e));
  }
  row.state = outcome.state;
  row.reason = outcome.reason;
  row.message = outcome.message;
  row.tracking = outcome.tracking;
  row.pickupCode = outcome.pickupCode;
  row.hasLabel = outcome.hasLabel;
  deps.onUpdate(row);
}
