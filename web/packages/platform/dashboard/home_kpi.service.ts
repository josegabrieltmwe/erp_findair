import { ofetch } from 'ofetch';

/**
 * Generic counts response — both endpoints (`/api_courier_kpis` and
 * `/api_cargo_kpis`) return the same shape: `{ data: Record<string,number> }`.
 */
export interface KpiCountsResponse {
  data: Record<string, number>;
  /** `generated_at`: hora (ISO) del dato más antiguo; `cache`: hit | computed | stale. */
  meta?: { anagrafica_id?: number; ms?: number; generated_at?: string; cache?: string[] } & WaitingMeta;
  error?: boolean | string;
}

/** `status: waiting`: el API lo está calculando; se vuelve a preguntar pasados `poll_after_ms`. */
export interface WaitingMeta {
  status?: string;
  poll_after_ms?: number;
}

const MAX_WAIT_MS = 45_000;

/** Repite `request` mientras el API responda «calculando». `onPartial` recibe lo que ya haya llegado. */
export async function pollWhileWaiting<T extends { meta?: WaitingMeta }>(
  request: () => Promise<T>,
  signal?: AbortSignal,
  onPartial?: (response: T) => void,
): Promise<T> {
  const started = Date.now();
  for (;;) {
    const res = await request();
    if (res.meta?.status !== 'waiting') return res;
    onPartial?.(res);
    if (Date.now() - started > MAX_WAIT_MS) throw new Error('The counters did not finish in time');
    await new Promise<void>((resolve) => setTimeout(resolve, Math.max(500, res.meta?.poll_after_ms ?? 1500)));
    if (signal?.aborted) throw Object.assign(new Error('Aborted'), { name: 'AbortError' });
  }
}

/** Generic fetcher — caller passes the endpoint and an AbortSignal. */
export async function fetchKpiCounts(
  endpoint: '/api_courier_kpis' | '/api_cargo_kpis',
  opts: {
    signal?: AbortSignal;
    basePath?: string;
    /** true = botón "Actualizar": el servidor recalcula (acotado a 1 vez cada 15 s por dato). */
    refresh?: boolean;
    /** Recibe el `meta` de la respuesta (hora de cálculo del dato). */
    onMeta?: (meta: KpiCountsResponse['meta']) => void;
    /** Cifras que ya han llegado mientras el resto se calcula. */
    onPartial?: (counts: Record<string, number>) => void;
  } = {},
): Promise<Record<string, number>> {
  // The two SPAs already have their own `http` ofetch instance with
  // credentials + session handling, but to keep this file standalone
  // (no @/services/* import) we use ofetch directly. The base path
  // is whatever the SPA mounts under (defaults to /erp/tmwe_json).
  const basePath = opts.basePath ?? '/bff/v1';
  const res = await pollWhileWaiting(
    () =>
      ofetch<KpiCountsResponse>(`${basePath}${endpoint}?async=1${opts.refresh ? '&refresh=1' : ''}`, {
        credentials: 'include',
        signal: opts.signal,
      }),
    opts.signal,
    (partial) => opts.onPartial?.({ ...partial.data }),
  );
  // El backend ya devuelve el tiempo de respuesta real (`meta.ms`); antes
  // nada lo leía. Solo en dev, para validar las estimaciones de QW1/QW2
  // contra el número real sin instrumentar nada en producción.
  if (import.meta.env.DEV && typeof res.meta?.ms === 'number') {
    console.debug(`[home-kpi] ${endpoint} resolved in ${res.meta.ms}ms`);
  }
  if (res.error || !res.data) {
    throw new Error(typeof res.error === 'string' ? res.error : 'Failed to load KPIs');
  }
  opts.onMeta?.(res.meta);
  return res.data;
}
