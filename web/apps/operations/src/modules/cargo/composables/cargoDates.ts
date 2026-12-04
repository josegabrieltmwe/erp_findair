/** El backend manda `0000-00-00[ 00:00:00]` para "sin fecha". */
export function hasDate(raw: unknown): boolean {
  const s = String(raw ?? "").trim();
  return s !== "" && s !== "0" && !s.startsWith("0000-00-00");
}

/** `YYYY-MM-DD…` en el formato del idioma activo; "" si no hay fecha. */
export function cargoDateLabel(raw: unknown, locale: string): string {
  if (!hasDate(raw)) return "";
  const m = String(raw).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return "";
  // Fecha local: `new Date("YYYY-MM-DD")` es UTC y puede restar un día.
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).toLocaleDateString(
    locale,
    { day: "2-digit", month: "2-digit", year: "numeric" },
  );
}
