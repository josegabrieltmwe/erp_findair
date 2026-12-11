import type { LinkedExpressTpc } from "@cargo/services/linked_express.service";

export type AirportSide = "origin" | "destination";

/**
 * Lados de la ruta sin aeropuerto que un tramo necesita (misma regla que el API, Shipment_From_Cargo_Service):
 * la recogida exige el aeropuerto de origen, la entrega el de destino y el handler ambos.
 */
export function missingAirportSides(
  cargo: Record<string, unknown> | null | undefined,
  tpc: LinkedExpressTpc,
): AirportSide[] {
  const has = (k: string) => String(cargo?.[k] ?? "").trim() !== "";
  const needs: AirportSide[] =
    tpc === "P"
      ? ["origin"]
      : tpc === "D"
        ? ["destination"]
        : ["origin", "destination"];
  return needs.filter(
    (s) => !has(s === "origin" ? "terminal_part" : "terminal_dest"),
  );
}

/** Clave i18n del texto «falta el aeropuerto de …» para esos lados (null si no falta ninguno). */
export function airportRequiredKey(sides: AirportSide[]): string | null {
  if (!sides.length) return null;
  return sides.length > 1
    ? "cargo.airportrequired.both"
    : `cargo.airportrequired.${sides[0]}`;
}
