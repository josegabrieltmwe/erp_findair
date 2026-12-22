/**
 * Expedición incompleta: texto del tooltip del icono de alerta de los listados (express y cargo).
 *
 * El API (`Shipment_Completeness_Service`) marca cada fila con `incomplete` (bool) y `missing` (códigos de los
 * datos que faltan para poder facturarla). Esta función convierte esos códigos en texto legible en el idioma del
 * usuario. Las claves `listing.incomplete.*` viven en los locales de cada módulo (shipment y cargo).
 */

/** Traductor mínimo: el `t` de vue-i18n cumple esta firma. */
export type IncompleteTranslate = (
  key: string,
  params?: Record<string, unknown>,
) => string;

/** Campos de una fila de listado que describen la completitud. */
export interface IncompleteRowFields {
  incomplete?: boolean;
  missing?: readonly string[];
}

/**
 * Etiqueta de un código de dato faltante. Si el idioma no tiene la clave (un código nuevo del API aún sin
 * traducir) se devuelve el código tal cual en vez de la clave i18n, para que el aviso siga siendo útil.
 */
export function missingFieldLabel(code: string, t: IncompleteTranslate): string {
  const key = `listing.incomplete.field.${code}`;
  const label = t(key);
  return label === key ? code : label;
}

/** «Falta: peso, proveedor». Cadena vacía si no se sabe qué falta (el icono sale igual, solo sin detalle). */
export function missingDetail(
  missing: readonly string[] | undefined,
  t: IncompleteTranslate,
): string {
  if (!missing || missing.length === 0) return "";
  const fields = missing.map((c) => missingFieldLabel(c, t)).join(", ");
  return t("listing.incomplete.missing", { fields });
}

/** ¿Hay que pintar el icono de alerta en esta fila? Solo si el API la marca como incompleta. */
export function isIncompleteRow(row: IncompleteRowFields): boolean {
  return row.incomplete === true;
}

/** Motivo con el que el API omite una expedición incompleta al marcarla como controlada. */
export const INCOMPLETE_SKIP_REASON = "INCOMPLETE";

/**
 * Texto de una expedición omitida por incompleta en el detalle del lote («Expedición incompleta. Falta: peso,
 * proveedor»). `skipped.missing` viene del API; sin él solo se dice que está incompleta.
 */
export function incompleteSkipText(
  skipped: { missing?: readonly string[] } | undefined,
  t: IncompleteTranslate,
): string {
  const detail = missingDetail(skipped?.missing, t);
  const title = t("listing.incomplete.title");
  return detail ? `${title}. ${detail}` : title;
}

/**
 * Texto del rechazo al marcar como controlada desde la ficha, o `null` si el error no es de incompletitud.
 *
 * Express: `error_code === "INCOMPLETE"` y `details.missing` (lista de códigos). Cargo: el API lanza una
 * validación cuyo mensaje trae `INCOMPLETE: ...; missing: a,b`. Ambos se muestran igual que en el lote.
 */
export function incompleteErrorText(
  res: { error?: string; error_code?: string; details?: { missing?: readonly string[] } },
  t: IncompleteTranslate,
): string | null {
  const isIncomplete =
    res.error_code === INCOMPLETE_SKIP_REASON ||
    /\bINCOMPLETE\b/.test(res.error ?? "");
  if (!isIncomplete) return null;
  let missing = res.details?.missing;
  if (!missing) {
    const m = /missing:\s*([\w,]+)/.exec(res.error ?? "");
    missing = m ? m[1].split(",") : undefined;
  }
  return `${t("listing.incomplete.cannot_control")} ${missingDetail(missing, t)}`.trim();
}
