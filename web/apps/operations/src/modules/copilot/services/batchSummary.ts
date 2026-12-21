/**
 * Datos que enseña cada tarjeta de «una expedición por fichero» (origen, destino, peso, bultos y qué falta).
 * Lee el `extracted_data` del API tal como viene (`departure`/`destination`/`parcel_info`) sin suponer que
 * esté completo: un packing list suelto, por ejemplo, no trae origen.
 */
import type { AiExtractResult } from "@shared/ai-extract/aiExtract.service";

export interface BatchCardInfo {
  origin: string;
  destination: string;
  weightKg?: number;
  pieces?: number;
  /** Ningún documento declaró de dónde sale la carga: hay que decirlo, no esconderlo. */
  missingOrigin: boolean;
  missingDestination: boolean;
  warnings: string[];
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function text(v: unknown): string {
  return typeof v === "string" || typeof v === "number" ? String(v).trim() : "";
}

function num(v: unknown): number | undefined {
  const n = typeof v === "number" ? v : Number(text(v).replace(",", "."));
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

/** «Dubai (DXB), AE»; vacío si no hay nada. */
function place(v: unknown): string {
  if (!isRecord(v)) return "";
  const city = text(v.city);
  const terminal = text(v.terminal);
  const country = text(v.country);
  const head = city && terminal ? `${city} (${terminal})` : city || terminal;
  return [head, country].filter(Boolean).join(", ");
}

export function describeBatchItem(result: AiExtractResult): BatchCardInfo {
  const e = result.extracted;
  const parcel = isRecord(e.parcel_info) ? e.parcel_info : {};
  const origin = place(e.departure);
  const destination = place(e.destination);
  return {
    origin,
    destination,
    weightKg: num(parcel.total_weight),
    pieces: num(parcel.parcel_count),
    missingOrigin: origin === "",
    missingDestination: destination === "",
    warnings: result.warnings,
  };
}
