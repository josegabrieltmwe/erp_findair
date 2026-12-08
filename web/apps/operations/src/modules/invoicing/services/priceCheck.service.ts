/**
 * Revisión de precios antes de facturar (`api_invoice_price_check*`). El cálculo va en segundo
 * plano: se crea, se sondea y se decide sobre las variaciones antes de emitir.
 */
import { http } from "./http";

export type RunStatus = "RUNNING" | "READY" | "EXPIRED" | "CANCELLED";
export type ItemStatus =
  | "PENDING"
  | "SAME"
  | "CHANGED"
  | "LOCKED"
  | "EXCLUDED"
  | "NO_PRICE"
  | "LIVE_QUOTE"
  | "ZERO_AMOUNT"
  | "STALE";
export type Decision = "APPLY" | "KEEP" | "KEEP_AND_LOCK";

export interface CustomerCheck {
  customer_id: number;
  total: number;
  pending: number;
  changed: number;
  undecided: number;
  stale: number;
  zero_amount: number;
  no_price: number;
}
export interface PriceCheckRun {
  run_id: number;
  status: RunStatus;
  total: number;
  done: number;
  by_status: Partial<Record<ItemStatus, number>>;
  customers: CustomerCheck[];
  increase: number;
  decrease: number;
  stalled: boolean;
  poll_after_ms: number;
}
export interface PriceCheckItem {
  item_id: number;
  shipment_type: "express" | "cargo";
  shipment_id: number;
  customer_id: number;
  customer_name: string;
  service_name: string;
  awb: string;
  shipment_date: string | null;
  status: ItemStatus;
  reason_code: string | null;
  current_price: number | null;
  new_price: number | null;
  current_weight: number | null;
  new_weight: number | null;
  decision: Decision | null;
}
export interface DecisionResult {
  applied: number;
  kept: number;
  locked: number;
  stale: number;
}

interface Envelope<T> {
  success: boolean;
  data: T;
}

export const priceCheckApi = {
  /** ¿Está activada? y, si hay, la última revisión vigente del periodo. */
  async state(
    dateFrom: string,
    dateTo: string,
  ): Promise<{ enabled: boolean; run: PriceCheckRun | null }> {
    const res = await http<
      Envelope<{ enabled: boolean; run: PriceCheckRun | null }>
    >("/api_invoice_price_check", {
      query: { latest: "1", date_from: dateFrom, date_to: dateTo },
    });
    return res.data;
  },
  async create(body: Record<string, unknown>): Promise<PriceCheckRun> {
    const res = await http<Envelope<PriceCheckRun>>(
      "/api_invoice_price_check",
      {
        method: "POST",
        body,
      },
    );
    return res.data;
  },
  async progress(runId: number): Promise<PriceCheckRun> {
    const res = await http<Envelope<PriceCheckRun>>(
      "/api_invoice_price_check",
      {
        query: { run_id: runId },
      },
    );
    return res.data;
  },
  async items(
    runId: number,
    filters: { customer_id?: number; status?: ItemStatus; page?: number },
  ): Promise<{ total: number; per_page: number; items: PriceCheckItem[] }> {
    const query: Record<string, string | number> = { run_id: runId };
    if (filters.customer_id) query.customer_id = filters.customer_id;
    if (filters.status) query.status = filters.status;
    if (filters.page) query.page = filters.page;
    const res = await http<
      Envelope<{ total: number; per_page: number; items: PriceCheckItem[] }>
    >("/api_invoice_price_check_items", { query });
    return res.data;
  },
  async decide(
    runId: number,
    decision: Decision,
    selector: { item_ids?: number[]; customer_ids?: number[]; all?: boolean },
  ): Promise<DecisionResult> {
    const res = await http<Envelope<DecisionResult>>(
      "/api_invoice_price_check_decision",
      { method: "POST", body: { run_id: runId, decision, ...selector } },
    );
    return res.data;
  },
};
