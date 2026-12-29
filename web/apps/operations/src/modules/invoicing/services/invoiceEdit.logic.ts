/**
 * Edición de una factura emitida: reglas que la pantalla aplica ANTES de llamar al API (el servidor las vuelve a
 * comprobar y manda). Aquí no hay red: solo decisiones sobre qué se puede tocar y cómo se arma el cuerpo.
 */
import type { InvoiceLine } from "./invoice.service";
import type { InvoiceLinePatch } from "./invoice.service";

/** Tipos de línea editables: cargo (`M` manual, `C` envío). El resto (cliente A, resumen IVA N, fuel F…) se regenera. */
const EDITABLE_LINE_TYPES = ["M", "C"];

export function isEditableLine(
  line: Pick<InvoiceLine, "tipo_record">,
): boolean {
  return EDITABLE_LINE_TYPES.includes(line.tipo_record);
}

/** Redondeo a céntimos sin errores de coma flotante (1.005 → 1.01). */
export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/** IVA de una línea: neto × tarifa. Sin tarifa (exenta o desconocida) es 0. */
export function vatAmount(
  net: number,
  rate: number | null | undefined,
): number {
  const r = Number(rate);
  if (!Number.isFinite(r) || r <= 0 || !Number.isFinite(net)) return 0;
  return round2((net * r) / 100);
}

export interface LineDraft {
  descriz: string;
  descrizEN: string;
  importo_netto: string | number;
  aliquota_iva: string | number | null;
  cod_iva: string;
  importo_iva: string | number;
  /** Si el usuario tocó el IVA a mano, deja de recalcularse al cambiar neto o tarifa. */
  ivaManual: boolean;
}

export function emptyLineDraft(): LineDraft {
  return {
    descriz: "",
    descrizEN: "",
    importo_netto: "",
    aliquota_iva: "",
    cod_iva: "",
    importo_iva: "",
    ivaManual: false,
  };
}

export function draftFromLine(line: InvoiceLine): LineDraft {
  return {
    descriz: line.descriz ?? "",
    descrizEN: line.descrizEN ?? "",
    importo_netto: line.importo_netto ?? "",
    aliquota_iva: line.aliquota_iva ?? "",
    cod_iva: line.cod_iva ?? "",
    importo_iva: line.importo_iva ?? "",
    // Al abrir una línea existente se respeta su IVA: solo se recalcula si cambia el neto o la tarifa.
    ivaManual: true,
  };
}

/** Número del formulario; acepta coma decimal (`12,5`). `null` si está vacío o no es un número. */
export function parseAmount(
  v: string | number | null | undefined,
): number | null {
  if (v === null || v === undefined) return null;
  const s = String(v).trim().replace(",", ".");
  if (s === "") return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export type LineErrors = Partial<
  Record<"descriz" | "importo_netto" | "aliquota_iva" | "importo_iva", string>
>;

/** Claves de error (i18n `invoicing.edit.err.*`); vacío = válido. */
export function validateLineDraft(d: LineDraft): LineErrors {
  const e: LineErrors = {};
  if (!d.descriz.trim()) e.descriz = "required";
  if (parseAmount(d.importo_netto) === null) e.importo_netto = "number";
  const rate =
    d.aliquota_iva === "" || d.aliquota_iva === null
      ? 0
      : parseAmount(d.aliquota_iva);
  if (rate === null || rate < 0 || rate > 100) e.aliquota_iva = "rate";
  const vat = parseAmount(d.importo_iva);
  if (vat === null && String(d.importo_iva).trim() !== "")
    e.importo_iva = "number";
  return e;
}

/** IVA que el formulario debe mostrar tras un cambio de neto o tarifa (si el usuario no lo fijó a mano). */
export function nextVat(d: LineDraft): string | number {
  if (d.ivaManual) return d.importo_iva;
  const net = parseAmount(d.importo_netto);
  if (net === null) return "";
  return vatAmount(net, parseAmount(d.aliquota_iva));
}

export function buildLinePatch(d: LineDraft): InvoiceLinePatch {
  const net = parseAmount(d.importo_netto) ?? 0;
  const rate = parseAmount(d.aliquota_iva);
  const vat = parseAmount(d.importo_iva);
  return {
    descriz: d.descriz.trim(),
    descrizEN: d.descrizEN.trim() || null,
    importo_netto: round2(net),
    importo_iva: round2(vat ?? vatAmount(net, rate)),
    aliquota_iva: rate,
    cod_iva: d.cod_iva.trim() || null,
  };
}

/** El año fiscal no cambia al editar la fecha (el API lo rechaza); así se avisa antes de ir al servidor. */
export function sameFiscalYear(current: string, next: string): boolean {
  return current.slice(0, 4) === next.slice(0, 4);
}

const YMD = /^\d{4}-\d{2}-\d{2}$/;

export function isValidYmd(v: string): boolean {
  if (!YMD.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

export interface HeaderDraft {
  data_fattura: string;
  descriz: string;
  note: string;
}

/** Solo viajan los campos que cambiaron: el servidor valida la fecha solo si cambia. */
export function buildHeaderPatch(
  original: HeaderDraft,
  draft: HeaderDraft,
): Partial<HeaderDraft> {
  const patch: Partial<HeaderDraft> = {};
  (Object.keys(draft) as (keyof HeaderDraft)[]).forEach((k) => {
    if ((draft[k] ?? "") !== (original[k] ?? "")) patch[k] = draft[k];
  });
  return patch;
}
