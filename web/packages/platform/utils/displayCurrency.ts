/**
 * Moneda de VISUALIZACIÓN del ERP (solo pantalla): estado reactivo, carga del snapshot de tasas y conversión pura.
 *
 * Todo se guarda y se calcula en la moneda real; esto solo cambia lo que se PINTA en las pantallas que lo piden
 * (cotizaciones, tarifas…). Facturas, cobros, reembolsos y todo lo que se envía al API usan `formatAmount` y nunca
 * pasan por aquí (regla D5: un total es de una sola moneda y no se suman monedas distintas).
 *
 * Conversión, la misma que `Display_Rates_Service::convert` del API (y que FindAir):
 *   destino = round(origen / tasa_origen * tasa_destino, decimales_destino), con EUR = 1 y redondeo mitad hacia arriba.
 */
import { ref, computed, type ComputedRef, type Ref } from 'vue';
import { http } from '../services/http';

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

const STORAGE_KEY = 'tmwe_display_currency';
/** Un snapshot de más de media hora se vuelve a pedir al elegir moneda. */
const MAX_SNAPSHOT_AGE_MS = 30 * 60 * 1000;

/** Moneda elegida para ver los importes; null = la original de cada importe. */
export const displayCurrency: Ref<string | null> = ref(null);
/** Snapshot de tasas cargado; null mientras no se haya pedido o si falló. */
export const displaySnapshot: Ref<DisplaySnapshot | null> = ref(null);

let loadedAt = 0;
let loading: Promise<boolean> | null = null;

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

function storage(): Storage | null {
  try {
    return typeof sessionStorage === 'undefined' ? null : sessionStorage;
  } catch {
    return null;
  }
}

function remember(code: string | null): void {
  const s = storage();
  if (!s) return;
  try {
    if (code) s.setItem(STORAGE_KEY, code);
    else s.removeItem(STORAGE_KEY);
  } catch {
    // almacenamiento no disponible: la elección vale solo en memoria
  }
}

function validSnapshot(value: unknown): value is DisplaySnapshot {
  const v = value as DisplaySnapshot | null;
  return !!v && v.base === 'EUR' && Array.isArray(v.rates) && v.rates.some((r) => r.code === 'EUR' && r.rate === 1);
}

/** Pide el snapshot de tasas (solo lectura). true si hay uno utilizable. */
export function loadDisplayRates(force = false): Promise<boolean> {
  if (!force && displaySnapshot.value && Date.now() - loadedAt < MAX_SNAPSHOT_AGE_MS) return Promise.resolve(true);
  if (loading) return loading;
  loading = (async () => {
    try {
      const res = await http<{ success?: boolean; data?: unknown }>('/api_currency_display_rates');
      const data = res?.success ? res.data : null;
      if (!validSnapshot(data)) return false;
      displaySnapshot.value = data;
      loadedAt = Date.now();
      return true;
    } catch {
      return false;
    } finally {
      loading = null;
    }
  })();
  return loading;
}

/**
 * Elegir la moneda de visualización. Solo pantalla: no se guarda en el servidor ni en la ficha; se recuerda en la
 * pestaña (sessionStorage). null/'' vuelve a la moneda original de cada importe. Sin tasa vigente para la moneda
 * pedida no cambia nada y devuelve false.
 */
export async function setDisplayCurrency(code: string | null): Promise<boolean> {
  const wanted = (code || '').trim().toUpperCase();
  if (!wanted) {
    displayCurrency.value = null;
    remember(null);
    return true;
  }
  if (!(await loadDisplayRates())) return false;
  if (!findRate(displaySnapshot.value, wanted)) return false;
  displayCurrency.value = wanted;
  remember(wanted);
  return true;
}

/** Recupera la elección de la pestaña al arrancar. */
export async function restoreDisplayCurrency(): Promise<void> {
  const saved = storage()?.getItem(STORAGE_KEY) ?? null;
  if (saved && /^[A-Z]{3}$/.test(saved)) await setDisplayCurrency(saved);
}

/** Para las SFC: moneda activa, monedas elegibles y acciones. */
export function useDisplayCurrency(): {
  active: ComputedRef<string | null>;
  options: ComputedRef<DisplayRate[]>;
  rateInfo: ComputedRef<{ rate: number; date: string } | null>;
  choose: (code: string | null) => Promise<boolean>;
  preload: () => Promise<boolean>;
} {
  return {
    active: computed(() => displayCurrency.value),
    options: computed(() => displaySnapshot.value?.rates ?? []),
    rateInfo: computed(() => {
      const r = displayCurrency.value ? findRate(displaySnapshot.value, displayCurrency.value) : null;
      return r ? { rate: r.rate, date: r.rate_date } : null;
    }),
    choose: setDisplayCurrency,
    preload: () => loadDisplayRates(),
  };
}
