import { describe, expect, it } from "vitest";
import {
  normalizeRate,
  type FlightRate,
} from "@cargo/services/flight_search.service";

/** Extras no cobrados de una published (`pricing.excluded_surcharges`): fuera del total, a coste. */
const published = (pricing: Record<string, unknown>): FlightRate =>
  ({
    short_id: "wc_x",
    airline_code: "IB",
    source: "published",
    client_price: { total: 1871.05 },
    currency: "EUR",
    pricing,
  }) as unknown as FlightRate;

describe("extras no cobrados de una tarifa", () => {
  it("los lee con su detalle y no los mezcla con los recargos", () => {
    const n = normalizeRate(
      published({
        excluded_surcharges: [
          {
            code: "EC",
            label: "Exceptional Circumstances",
            cost: 0.35,
            amount_supplier: 490,
            currency: "EUR",
            calculation: { formula: "weight * cost", weight: 1400 },
          },
          {
            code: "NST",
            name: "Non-Stackable Terminal",
            cost: 325,
            amount_supplier: 325,
            calculation: { formula: "fixed" },
          },
        ],
      }),
    );

    expect(
      n._extras_n.map((e) => [e.code, e.amount, e.per, e.quantity]),
    ).toEqual([
      ["EC", 490, "kg", 1400],
      ["NST", 325, null, null],
    ]);
    expect(n._surcharges_n).toEqual([]);
    expect(n._client_price_n).toBe(1871.05);
  });

  it("sin la lista (cliente u otra fuente) queda vacio", () => {
    expect(normalizeRate(published({}))._extras_n).toEqual([]);
  });
});
