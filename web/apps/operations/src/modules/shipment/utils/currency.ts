import { formatAmount } from "@shared/utils/format";
import { i18n } from "@shipment/plugins/i18n";

/**
 * Importe con el idioma activo y los decimales de su moneda (D9). Antes reexportaba `formatMoneyIT` (estilo italiano
 * fijo «€ 1.234,56»). Lee el idioma del i18n global, así que sigue siendo reactivo dentro de plantillas y computeds.
 */
export function formatMoney(
  amount: number | string | null | undefined,
  currency = "EUR",
): string {
  const loc = (i18n.global as { locale?: { value?: string } }).locale?.value;
  return formatAmount(amount, currency, loc ? String(loc) : undefined);
}
