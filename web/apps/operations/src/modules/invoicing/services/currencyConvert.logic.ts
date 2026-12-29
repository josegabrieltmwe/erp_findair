/** Lógica pura de «convertir a euros» una factura de proveedor en otra moneda (legado `fatt_f_form_change.php`). */

export type ConvertError =
  | "currency_required"
  | "amount_required"
  | "date_required"
  | "date_invalid"
  | null;

export interface ConvertDraft {
  currency: string;
  amount: number | null | undefined;
  date: string;
}

function isYmd(v: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

export function validateConvert(d: ConvertDraft): ConvertError {
  if (!d.currency || d.currency === "EUR") return "currency_required";
  const a = Number(d.amount);
  if (
    d.amount === null ||
    d.amount === undefined ||
    !Number.isFinite(a) ||
    a <= 0
  )
    return "amount_required";
  if (!d.date) return "date_required";
  return isYmd(d.date) ? null : "date_invalid";
}

/** Monedas que se pueden elegir: las de la tabla de tasas, sin el euro, sin repetir y sin tasa vacía. */
export function convertibleCurrencies(
  rates: { sigla: string; nome: string; rate_per_eur: number | null }[],
): { sigla: string; nome: string }[] {
  const seen = new Set<string>();
  const out: { sigla: string; nome: string }[] = [];
  for (const r of rates) {
    const s = (r.sigla || "").toUpperCase();
    if (!s || s === "EUR" || seen.has(s) || !(Number(r.rate_per_eur) > 0))
      continue;
    seen.add(s);
    out.push({ sigla: s, nome: r.nome });
  }
  return out.sort((a, b) => a.sigla.localeCompare(b.sigla));
}

export function buildConvertBody(
  invoiceId: number,
  d: ConvertDraft,
): Record<string, unknown> {
  return {
    invoice_id: invoiceId,
    currency: d.currency.toUpperCase(),
    foreign_amount: Number(d.amount),
    date: d.date,
  };
}
