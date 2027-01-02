/**
 * Shipment pricing breakdown REST client.
 *
 * Backend: tmwe_json\controller\web\courier\pricing\Web_Shipment_Pricing_Breakdown_Controller
 * Endpoint: GET /api_shipment_pricing_breakdown?shipment_id=N
 *
 * Shape mirrors the cargo equivalent so the modal component can be a
 * straight port. Differences specific to courier: the carrier cost
 * comes from `costo_previsto`/`costo_reale` directly (no per-line
 * recalc); supplements are returned both globally in `lines` and
 * split into `client_supplements` / `supplier_supplements` so the UI
 * can render them under the "Carico" tab when relevant.
 */
import { awaitQueued } from "@shared/async/awaitQueued";
import { http } from "./http";

export interface ShipmentPricingLine {
  id: number;
  id_cargo: number;
  tipo: string;
  type: string;
  code: string;
  nome: string;
  somma: string;
  costo_unit: number;
  costo_min: number;
  costo_max: number;
}

export interface ShipmentPricingSupplement {
  id: number;
  code: string;
  description: string;
  attivo: "S" | "N" | string;
  amount: number;
  valuta: string;
}

export interface PriceStep {
  type:
    | "tariff"
    | "price_increase"
    | "extra_weight"
    | "supplement"
    | "extra_leg"
    | "courier_choice"
    | "courier_cost"
    | "courier_fuel"
    | "margin";
  name: string;
  amount: number;
  subtotal: number;
}

export interface PriceCheck {
  id: number;
  name: string;
  /** true: any condition triggers it; false: all of them. */
  any: boolean;
  conditions: { key: string; value: number }[];
  applied: boolean;
}

export interface PriceLimit {
  key: string;
  limit: number;
  value: number;
  exceeded: boolean;
}

/** What the supplier's courier returns today; only on request. */
export interface LiveRates {
  success: boolean;
  courier: string;
  error: string | null;
  rates: {
    code: string;
    name: string;
    net: number;
    fuel: number;
    total: number;
    currency: string;
    /** The rate maps to this shipment's supplier service. */
    matches: boolean;
  }[];
}

/** One side of the recalculation. Only `available`/`reason` when it could not be priced. */
export interface PriceSide {
  available: boolean;
  reason: string | null;
  service?: { id: number; name: string; courier: string };
  route?: {
    origin: string;
    destination: string;
    date: string;
    packages: {
      weight: number;
      length: number;
      width: number;
      height: number;
      quantity: number;
    }[];
  };
  price_list?: {
    id: number;
    name: string;
    type: "L" | "P";
    currency: string;
  } | null;
  zone?: {
    code: string;
    subzone: string;
    km: number;
    remote: boolean;
    south_italy: boolean;
  } | null;
  weight?: {
    declared: number;
    /** Sum of the parcel weights. */
    measured: number;
    /** Reported by the supplier; not sent to users who cannot see costs. */
    supplier?: number;
    volumetric: number;
    billable: number;
    coefficient: number;
    minimum_applied: boolean;
  } | null;
  bracket?: {
    weight: number;
    minimum_cost_applied: boolean;
    approximate: boolean;
  } | null;
  steps?: PriceStep[];
  fuel?: {
    percent: number;
    service_percent: number;
    client_percent: number;
    amount: number;
  } | null;
  total?: number;
  /** Currency of the price list: steps, fuel and total are expressed in it. */
  currency?: string;
  total_eur?: number;
  checks?: PriceCheck[];
  limits?: PriceLimit[];
}

export interface PriceProfit {
  cost: number;
  profit: number;
  percent: number;
}

export interface ShipmentPriceComposition {
  sale: PriceSide | null;
  cost: PriceSide | null;
  comparison: {
    key: "sale_net" | "sale_fuel" | "cost_net" | "cost_fuel";
    stored: number;
    recalculated: number | null;
    differs: boolean;
  }[];
  /** null when the user may not see supplier costs. */
  margins: {
    sale_total: number;
    expected: PriceProfit;
    real: PriceProfit | null;
    legacy_expected: number;
    legacy_real: number | null;
  } | null;
}

export interface ShipmentPricingBreakdown {
  composition?: ShipmentPriceComposition;
  base: {
    peso_tassabile: number;
    coeff_volm: number;
    scaglione_kg: number;
    scaglione_pr: number;
  };
  lines: ShipmentPricingLine[];
  surcharges: { code: string; amount: number; valuta: string }[];
  insurance: {
    perc: number;
    min: number;
    amount: number;
    valuta: string;
  } | null;
  currency_chain: string[];
  totals: {
    costo: number | null;
    carico: number;
    profit_perc: number | null;
    utile_previsto: number | null;
  };
  client_supplements: ShipmentPricingSupplement[];
  supplier_supplements: ShipmentPricingSupplement[];
  shipment: {
    id: number;
    colli: number;
    peso: number;
    peso_tassato: number;
    peso_reale: number;
    postfatt: number;
    giac_ricons: number;
  };
}

export const shipmentPricingService = {
  breakdown(shipment_id: number): Promise<ShipmentPricingBreakdown> {
    return http<ShipmentPricingBreakdown>("/api_shipment_pricing_breakdown", {
      query: { shipment_id },
    });
  },
  /**
   * Recalculates the price step by step; separate call because it can be slow. When a supplier has to quote live the
   * API queues it (202 {request_id}) and this waits for the result; `signal` stops waiting and cancels it.
   */
  async composition(
    shipment_id: number,
    lang: string,
    signal?: AbortSignal,
  ): Promise<ShipmentPriceComposition | null> {
    type Answer = { composition?: ShipmentPriceComposition | null };
    const get = (query: Record<string, string | number>) =>
      http<Answer>("/api_shipment_pricing_breakdown", { query });
    const first = await get({
      shipment_id,
      composition: 1,
      lang: lang.toUpperCase(),
      async: 1,
    });
    const res = await awaitQueued<Answer>(
      first,
      (request_id) => get({ shipment_id, request_id }),
      200_000,
      { signal },
    );
    return res.composition ?? null;
  },
  async liveRates(shipment_id: number): Promise<LiveRates | null> {
    const res = await http<{ live_rates?: LiveRates | null }>(
      "/api_shipment_pricing_breakdown",
      { query: { shipment_id, live: 1 } },
    );
    return res.live_rates ?? null;
  },
};
