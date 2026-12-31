/**
 * Enlaces de contacto (WhatsApp, e-mail, llamada) a partir de los datos libres de una dirección.
 * Puro y sin dependencias: lo usa ContactMenu en las fichas de cargo y courier.
 */

/** Solo dígitos y el «+» inicial; devuelve "" si no hay al menos 6 dígitos (no es un teléfono usable). */
export function normalizePhone(raw: string | null | undefined): string {
  const s = String(raw ?? "").trim();
  if (!s) return "";
  const lead = s.startsWith("+") ? "+" : s.startsWith("00") ? "+" : "";
  const digits = s.replace(/\D/g, "").replace(/^00/, "");
  return digits.length >= 6 ? `${lead}${digits}` : "";
}

/** WhatsApp exige el número internacional sin «+»; sin prefijo internacional no se puede asegurar el país. */
export function whatsappUrl(raw: string | null | undefined): string {
  const n = normalizePhone(raw);
  return n.startsWith("+") ? `https://wa.me/${n.slice(1)}` : "";
}

export function telUrl(raw: string | null | undefined): string {
  const n = normalizePhone(raw);
  return n ? `tel:${n}` : "";
}

const MAIL_RE = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/;

/** Primer e-mail válido de un texto que puede traer varios separados por coma o punto y coma. */
export function firstEmail(raw: string | null | undefined): string {
  for (const part of String(raw ?? "").split(/[;,\s]+/)) {
    if (MAIL_RE.test(part)) return part;
  }
  return "";
}

export function mailtoUrl(raw: string | null | undefined): string {
  const m = firstEmail(raw);
  return m ? `mailto:${m}` : "";
}
