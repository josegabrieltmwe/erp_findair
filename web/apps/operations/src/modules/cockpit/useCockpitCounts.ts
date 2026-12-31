/**
 * Números de las colas. Cada fuente se pide por separado y pinta en cuanto responde; una que falla deja
 * sus colas en «n/d» (`null`). El último valor bueno se guarda para enseñarlo al entrar.
 */
import { onBeforeUnmount, onMounted, ref } from "vue";
import { ofetch } from "ofetch";
import { fetchKpiCounts, pollWhileWaiting, type WaitingMeta } from "@shared/dashboard/home_kpi.service";
import { countRequests } from "@shared/dashboard/today_catalog";
import { totalOf } from "@shared/dashboard/today_special.service";
import { http } from "@shared/anagrafiche/services/http";
import { crmService, type CrmListFilters } from "@/modules/crm/services/crm.service";
import { paymentsApi } from "@/modules/payments/services/payments.service";
import type { PaymentStatop } from "@/modules/payments/types";
import { shipmentListService } from "@shipment/services/shipment.service";
import { buildShipmentListQuery, parseShipmentListQuery } from "@shipment/stores/shipment_list.store";
import { tileQuery } from "@/modules/home/queue/queue_catalog";
import { COCKPIT_QUEUES, type CockpitQueue } from "./catalog";

const BASE_PATH = "/bff/v1";
const STORAGE_KEY = "tmwe_cockpit_counts_v1";
export const REFRESH_MS = 2 * 60_000;

type Counts = Record<string, number | null>;

interface Indicators {
  indicators?: Record<string, number | { count?: number; error?: unknown }>;
  meta?: WaitingMeta;
  error?: boolean | string;
}

function readStored(): Counts {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as Counts;
    return Object.fromEntries(Object.entries(raw).filter(([, v]) => typeof v === "number"));
  } catch {
    return {};
  }
}

async function fetchIndicators(ids: string[]): Promise<Record<string, number | null>> {
  const query = new URLSearchParams({ ids: ids.join(","), async: "1" });
  const res = await pollWhileWaiting(() =>
    ofetch<Indicators>(`${BASE_PATH}/api_home_box_indicators?${query}`, { credentials: "include" }),
  );
  if (res.error || !res.indicators) throw new Error(String(res.error || "indicators"));
  // Un indicador que el API no logra contar llega como {count:0, error}: no es un cero.
  return Object.fromEntries(
    Object.entries(res.indicators).map(([k, v]) => [k, typeof v === "number" ? v : v.error ? null : Number(v.count ?? 0)]),
  );
}

/** El total de la misma consulta que llena la cola: cuadra por construcción. */
async function listTotal(q: CockpitQueue): Promise<number> {
  if (q.kind === "shipment") {
    const state = parseShipmentListQuery(tileQuery(q.tile));
    const res = await shipmentListService.fetch(buildShipmentListQuery({ ...state, page: 1, per_page: 1 }));
    if (res.error) throw new Error(res.message ?? "list");
    return totalOf({ pagination: res.pagination });
  }
  if (q.kind === "crm") return (await crmService.list(q.tile.link.query as CrmListFilters, 1, 1)).total;
  if (q.kind === "payments") {
    const statop = q.tile.link.query.statop as PaymentStatop;
    return (await paymentsApi.list({ statop, tipo: "A" }, { page: 1, perPage: 1 })).total;
  }
  throw new Error(`sin conteo para ${q.key}`);
}

async function todayTotal(id: string): Promise<number> {
  const req = countRequests()[id];
  return totalOf(await http<{ pagination?: { total?: number } }>(req.path, { query: req.query }));
}

export function useCockpitCounts(queues: readonly CockpitQueue[] = COCKPIT_QUEUES) {
  const counts = ref<Counts>(readStored());
  const updatedAt = ref<number | null>(null);
  const loading = ref(false);

  function apply(values: Counts): void {
    counts.value = { ...counts.value, ...values };
  }

  /** Reparte lo que devuelve una fuente entre las colas que la usan. */
  async function source(from: "courier" | "cargo" | "indicators", fetch: () => Promise<Record<string, number | null>>) {
    const mine = queues.filter((q) => q.counter?.from === from);
    if (!mine.length) return;
    const assign = (values: Record<string, number | null>) =>
      mine.map((q) => [q.key, values[(q.counter as { id: string }).id] ?? null] as const);
    try {
      apply(Object.fromEntries(assign(await fetch())));
    } catch {
      apply(Object.fromEntries(mine.map((q) => [q.key, null])));
    }
  }

  async function single(q: CockpitQueue): Promise<void> {
    try {
      const n = q.counter?.from === "today" ? await todayTotal(q.counter.id) : await listTotal(q);
      apply({ [q.key]: n });
    } catch {
      apply({ [q.key]: null });
    }
  }

  async function load(refresh = false): Promise<void> {
    if (loading.value) return;
    loading.value = true;
    const indicatorIds = queues.flatMap((q) => (q.counter?.from === "indicators" ? [q.counter.id] : []));
    await Promise.all([
      source("courier", () => fetchKpiCounts("/api_courier_kpis", { basePath: BASE_PATH, refresh })),
      source("cargo", () => fetchKpiCounts("/api_cargo_kpis", { basePath: BASE_PATH, refresh })),
      source("indicators", () => fetchIndicators(indicatorIds)),
      ...queues.filter((q) => q.counter?.from === "list" || q.counter?.from === "today").map(single),
    ]);
    loading.value = false;
    updatedAt.value = Date.now();
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(counts.value));
    } catch {
      /* sin almacenamiento el cockpit funciona igual */
    }
  }

  let timer: ReturnType<typeof setInterval> | undefined;
  onMounted(() => {
    void load();
    timer = setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, REFRESH_MS);
  });
  onBeforeUnmount(() => clearInterval(timer));

  return { counts, updatedAt, loading, load };
}
