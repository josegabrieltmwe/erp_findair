import { i18n } from "../../../plugins/i18n";

/**
 * Codigos de negocio del API (422/409) con frase propia en `invoicing.errors.<CODIGO>`.
 * Antes el operador veia el detalle crudo del backend (en espanol y tecnico),
 * p. ej. «IVA_SIN_CAUSAL_SDI: ...». Collaudo 13/11 (S7).
 */
const KNOWN = new Set([
  "IVA_SIN_CAUSAL_SDI",
  "INVOICE_DATE_IN_THE_FUTURE",
  "INVOICE_DATE_BEFORE_SERVICE",
  "FISCAL_YEAR_CLOSED",
  "CURRENCY_RATE_MISSING",
  // Collaudo 13/11, item 24: api_invoice_generate devolvia estos mensajes en
  // espanol sin codigo traducible.
  "BILLING_DATE_REQUIRED",
  "BILLING_DATE_RANGE_INVALID",
  "BILLING_INVOICE_DATE_INVALID",
  "BILLING_INVOICE_DATE_BEFORE_PERIOD",
  "BILLING_NO_PARTNER",
  // Collaudo 17/11 (N66): Invoice_Batch_Generation_Service devolvia este
  // mensaje en espanol, de forma literal, sin error_code.
  "BILLING_PAYMENT_METHOD_EXPIRED",
  "CLIENT_NOT_OWNED",
  "INVOICE_DATE_NOT_CHRONOLOGICAL",
  // Revisión de precios antes de facturar.
  "PRICE_CHECK_REQUIRED",
  "PRICE_CHECK_NOT_FOUND",
  "PRICE_CHECK_EXPIRED",
  "PRICE_CHECK_OTHER_PERIOD",
  "PRICE_CHECK_NEW_SHIPMENT",
  "PRICE_CHECK_RUNNING",
  "PRICE_CHECK_STALE",
  "PRICE_CHECK_UNDECIDED",
  "PRICE_CHECK_UNAVAILABLE",
  "PRICE_CHECK_DISABLED",
  "PRICE_CHECK_NOTHING_TO_BILL",
  "PRICE_CHECK_STORE_FAILED",
  "PRICE_CHECK_NO_SELECTION",
]);

/**
 * Frase traducida para un error del API; si el codigo no esta en el mapa (o no
 * hay codigo) se devuelve el mensaje original, sin tocarlo.
 */
export function apiErrorText(
  err: { errorCode?: string; message?: string } | null | undefined,
): string {
  const code = err?.errorCode;
  const raw = err?.message ?? "";
  if (code && KNOWN.has(code)) {
    const key = `invoicing.errors.${code}`;
    if (i18n.global.te(key)) return String(i18n.global.t(key));
  }
  return raw;
}
