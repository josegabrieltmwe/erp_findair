/**
 * Moneda de VISUALIZACIÓN del ERP (solo pantalla): carga del snapshot de tasas y elección de la moneda.
 *
 * Todo se guarda y se calcula en la moneda real; esto solo cambia lo que se PINTA en las pantallas que lo piden
 * (cotizaciones, tarifas…). Facturas, cobros, reembolsos y todo lo que se envía al API usan `formatAmount` y nunca
 * pasan por aquí (regla D5: un total es de una sola moneda y no se suman monedas distintas).
 *
 * El estado y la conversión pura viven en displayCurrencyCore.ts (se reexportan aquí).
 */
import { computed, type ComputedRef } from 'vue';
import { http } from '../services/http';
import { displayCurrency, displaySnapshot, findRate, type DisplayRate, type DisplaySnapshot } from './displayCurrencyCore';

export * from './displayCurrencyCore';

const STORAGE_KEY = 'tmwe_display_currency';
/** Un snapshot de más de media hora se vuelve a pedir al elegir moneda. */
const MAX_SNAPSHOT_AGE_MS = 30 * 60 * 1000;

let loadedAt = 0;
let loading: Promise<boolean> | null = null;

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
