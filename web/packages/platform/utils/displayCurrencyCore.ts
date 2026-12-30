/**
 * Núcleo PURO de la moneda de VISUALIZACIÓN del ERP: estado reactivo y conversión, sin red ni dependencias del resto de
 * la plataforma (format.ts lo importa; al revés habría un ciclo). La carga del snapshot y la elección van en
 * displayCurrency.ts.
 *
 * Conversión, la misma que `Display_Rates_Service::convert` del API (y que FindAir):
 *   destino = round(origen / tasa_origen * tasa_destino, decimales_destino), con EUR = 1 y redondeo mitad hacia arriba.
 */
import { ref, type Ref } from 'vue';

export interface DisplayRate {
  code: string;
  name: string;
  /** Unidades de la divisa por 1 EUR. */
  rate: number;
  rate_date: string;
  decimals: number;
}

export interface DisplaySnapshot {
  base: 'EUR';
  date: string;
  max_age_days: number;
  count: number;
  rates: DisplayRate[];
}

/** Moneda elegida para ver los importes; null = la original de cada importe. */
export const displayCurrency: Ref<string | null> = ref(null);
/** Snapshot de tasas cargado; null mientras no se haya pedido o si falló. */
export const displaySnapshot: Ref<DisplaySnapshot | null> = ref(null);

/** round() de PHP: mitad alejándose de cero, con el pre-redondeo a 15 cifras significativas. */
export function phpRound(value: number, decimals: number): number {
  const factor = 10 ** Math.max(0, decimals);
  const scaled = Number((Math.abs(value) * factor).toPrecision(15));
  const rounded = Math.round(scaled) / factor;
  return value < 0 ? -rounded : rounded;
}

export function findRate(snapshot: DisplaySnapshot | null, code: string): DisplayRate | null {
  if (!snapshot) return null;
  const wanted = code.trim().toUpperCase();
  return snapshot.rates.find((r) => r.code === wanted) ?? null;
}

/** Importe convertido entre dos monedas del snapshot; null si falta alguna (nunca paridad por defecto). */
export function convertAmount(amount: number, from: string, to: string, snapshot: DisplaySnapshot | null): number | null {
  if (!Number.isFinite(amount)) return null;
  const a = from.trim().toUpperCase();
  const b = to.trim().toUpperCase();
  const origin = findRate(snapshot, a);
  const target = findRate(snapshot, b);
  if (!origin || !target) return null;
  if (a === b) return amount;
  return phpRound((amount / origin.rate) * target.rate, target.decimals);
}

/**
 * Importe a mostrar con la moneda de visualización activa, o null si no hay que convertir (sin moneda elegida, misma
 * moneda o sin tasa para alguna de las dos): en esos casos el llamador pinta el importe original.
 */
export function displayedAmount(
  amount: number,
  currency: string | null | undefined,
): { amount: number; currency: string; decimals: number } | null {
  const target = displayCurrency.value;
  const from = (currency || '').trim().toUpperCase();
  if (!target || !from || target === from) return null;
  const converted = convertAmount(amount, from, target, displaySnapshot.value);
  if (converted === null) return null;
  return { amount: converted, currency: target, decimals: findRate(displaySnapshot.value, target)?.decimals ?? 2 };
}

/** Divisas sin decimales y con tres (ISO 4217): las mismas listas que `Currency_Rounding_Service` del API. */
const ZERO_DECIMALS = ['BIF', 'CLP', 'DJF', 'GNF', 'ISK', 'JPY', 'KMF', 'KRW', 'PYG', 'RWF', 'UGX', 'UYI', 'VND', 'VUV', 'XAF', 'XOF', 'XPF'];
const THREE_DECIMALS = ['BHD', 'IQD', 'JOD', 'KWD', 'LYD', 'OMR', 'TND'];

/** Decimales de una divisa (0, 2 o 3): `toFixed(2)` fijo falsea el JPY y el VND. */
export function isoDecimals(currency: string | null | undefined): number {
  const c = (currency || '').trim().toUpperCase();
  if (ZERO_DECIMALS.includes(c)) return 0;
  if (THREE_DECIMALS.includes(c)) return 3;
  return 2;
}

/**
 * Unidades menores (céntimos, o yenes enteros en JPY) → importe en unidades de la divisa. `minor / 100` fijo mostraría
 * el JPY y el VND ×100: el divisor sale de los decimales ISO de cada divisa.
 */
export function minorToMajor(minor: number, currency: string | null | undefined): number {
  return minor / 10 ** isoDecimals(currency);
}
