/**
 * Linked-express service — crea las legs express (recogida/entrega/handler)
 * de un cargo llamando a `ajax_shipment_from_cargo`
 * (Ajax_Shipment_From_Cargo_Controller → Shipment_From_Cargo_Service).
 *
 * El backend puebla la nueva expedición con los datos del cargo (colli, peso,
 * direcciones, suplementos, servicio) — paridad legacy `spedy.php:32-94` — y
 * actualiza el cargo con el `shipment_id` creado. Devuelve ese id para poder
 * abrir el detalle de la express al instante, SIN recarga de página (antes se
 * navegaba a `/shipment?from_cargo=…`, que recargaba toda la app).
 *
 * `tpc`: P (recogida), D (entrega), H (handler). El 'C' legacy (consegna) es
 * el 'D' moderno; aquí ya trabajamos con el contrato P/D/H.
 */

import { http } from "@cargo/services/http";

export type LinkedExpressTpc = "P" | "D" | "H";

export interface CreateFromCargoResult {
  /** true solo si el API confirmó Y devolvió un id de expedición > 0. */
  success: boolean;
  /** Id de la express creada (0 si no llegó). */
  shipment_id: number;
  /** Código/texto de error del API (no se muestra tal cual: el FE usa i18n). */
  error?: string;
  /** Código estable del API (`TERMINAL_ADDRESS_MISSING`...). */
  error_code?: string;
  /** Si el terminal del cargo no tiene dirección de entrega: de qué terminal se trata. */
  terminal_missing?: TerminalAddressMissing;
}

/** `details` de `TERMINAL_ADDRESS_MISSING` (Shipment_From_Cargo_Service::terminal_without_delivery_address). */
export interface TerminalAddressMissing {
  sigla: string;
  exists: boolean;
  terminal_id: number;
  /** La IA puede proponer una dirección (el terminal existe). */
  can_suggest: boolean;
  side: "origin" | "destination";
}

export const TERMINAL_ADDRESS_MISSING = "TERMINAL_ADDRESS_MISSING";

/** Respuesta cruda de `ajax_shipment_from_cargo`: el id viaja en `data`. */
interface RawFromCargoResponse {
  success?: boolean;
  data?: { shipment_id?: number | string | null } | null;
  shipment_id?: number | string | null;
  error?: unknown;
  error_code?: string;
  details?: Partial<TerminalAddressMissing> | null;
  message?: string;
}

/**
 * Normaliza la respuesta de `ajax_shipment_from_cargo`. El API responde
 * `{success, data:{shipment_id,…}, message}`; versiones anteriores ponían
 * `shipment_id` en la raíz. Se aceptan ambas y el éxito exige id > 0.
 */
export function normalizeFromCargoResponse(
  raw: unknown,
): CreateFromCargoResult {
  const r = (raw ?? {}) as RawFromCargoResponse;
  const n = Number(r.data?.shipment_id ?? r.shipment_id ?? 0);
  const id = Number.isFinite(n) && n > 0 ? Math.trunc(n) : 0;
  const success = r.success === true && id > 0;
  const out: CreateFromCargoResult = { success, shipment_id: id };
  if (!success) {
    const e = r.error;
    out.error =
      typeof e === "string"
        ? e
        : e && typeof e === "object" && "code" in e
          ? String((e as { code?: unknown }).code ?? "")
          : undefined;
    if (typeof r.error_code === "string" && r.error_code) {
      out.error_code = r.error_code;
    }
    if (r.error_code === TERMINAL_ADDRESS_MISSING && r.details?.sigla) {
      out.terminal_missing = {
        sigla: String(r.details.sigla),
        exists: r.details.exists !== false,
        terminal_id: Number(r.details.terminal_id ?? 0),
        can_suggest: r.details.can_suggest === true,
        side: r.details.side === "origin" ? "origin" : "destination",
      };
    }
  }
  return out;
}

/**
 * El cliente HTTP lanza `ApiError` en los 4xx/5xx. Se lee por duck-typing (`payload`), no con `instanceof`: puede
 * haber dos copias de la clase. Devuelve null si el error no trae el cuerpo del API.
 */
export function fromCargoFailure(err: unknown): CreateFromCargoResult | null {
  const payload = (err as { payload?: unknown } | null)?.payload;
  if (!payload || typeof payload !== "object") return null;
  const res = normalizeFromCargoResponse({
    ...(payload as RawFromCargoResponse),
    success: false,
  });
  return res.error_code || res.error ? res : null;
}

export const linkedExpressService = {
  /**
   * Crea la leg express `tpc` a partir del cargo `cargoId`.
   * Resuelve con `{ success, shipment_id }` ya normalizado.
   */
  async createFromCargo(
    cargoId: number,
    tpc: LinkedExpressTpc,
    opts: { allowMissingTerminalAddress?: boolean } = {},
  ): Promise<CreateFromCargoResult> {
    try {
      const raw = await http<RawFromCargoResponse>(
        "/ajax_shipment_from_cargo",
        {
          method: "POST",
          body: {
            cargo_id: cargoId,
            tpc,
            ...(opts.allowMissingTerminalAddress
              ? { allow_missing_terminal_address: true }
              : {}),
          },
          inlineErrors: true,
        } as never,
      );
      return normalizeFromCargoResponse(raw);
    } catch (err) {
      // Un fallo con cuerpo del API (p. ej. 422 de dirección de terminal) se devuelve normalizado.
      const failed = fromCargoFailure(err);
      if (failed) return failed;
      throw err;
    }
  },
};
