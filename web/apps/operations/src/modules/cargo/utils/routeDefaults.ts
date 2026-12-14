/** Valores de ruta que la búsqueda de vuelos toma cuando el cargo aún no los tiene. */

/** Aeropuerto de una dirección en mayúsculas ('' si no tiene; el legado guarda «0» para «ninguno»). */
export function addressAirport(value: unknown): string {
  const iata = String(value ?? "")
    .trim()
    .toUpperCase();
  return iata === "0" ? "" : iata;
}

/** `YYYY-MM-DD` de una fecha o fecha-hora de la API ('' si está vacía o es la fecha cero). */
function isoDay(value: unknown): string {
  const day = String(value ?? "").slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(day) && !day.startsWith("0000") ? day : "";
}

function nextDay(day: string): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/**
 * Fecha propuesta para buscar vuelos: la de salida del cargo; sin ella, el día siguiente al de la expedición.
 * Las aerolíneas no cotizan fechas pasadas, así que una ya vencida se sustituye por mañana.
 */
export function defaultSearchDate(
  cargo: { data_sped0?: unknown; data_sped1?: unknown },
  today: string,
): string {
  const departure = isoDay(cargo.data_sped1);
  if (departure >= today) return departure;
  const created = isoDay(cargo.data_sped0);
  const next = created ? nextDay(created) : "";
  return next >= today ? next : nextDay(today);
}
