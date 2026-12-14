import { describe, expect, it } from "vitest";
import {
  goodsRank,
  groupBySimilarity,
  sortByGoods,
  type NormalizedRate,
} from "@cargo/services/flight_search.service";

const rate = (key: string, code: string, price: number): NormalizedRate =>
  ({
    _rowKey: key,
    source: "published",
    airline_code: "EY",
    _client_price_n: price,
    service: { code },
  }) as unknown as NormalizedRate;

const keys = (list: NormalizedRate[]): string[] => list.map((r) => r._rowKey);

/** Ya ordenadas por precio, como llegan a `sortByGoods`. */
const byPrice = [
  rate("avi", "AVI", 400),
  rate("per", "PER", 410),
  rate("gen", "GEN", 500),
  rate("dgr", "DGR", 620),
];

describe("orden de tarifas según la mercancía", () => {
  it("con mercancía peligrosa van primero las DG, luego las generales", () => {
    expect(keys(sortByGoods(byPrice, "DGR"))).toEqual([
      "dgr",
      "gen",
      "avi",
      "per",
    ]);
  });

  it("con carga general las especiales no encabezan por ser más baratas", () => {
    expect(keys(sortByGoods(byPrice, ""))).toEqual([
      "gen",
      "avi",
      "per",
      "dgr",
    ]);
  });

  it("con perecederos va primero su categoría", () => {
    expect(keys(sortByGoods(byPrice, "PER"))).toEqual([
      "per",
      "gen",
      "avi",
      "dgr",
    ]);
  });

  it("las fuentes sin categoría cuentan como generales", () => {
    const klm = { source: "klm_quote" } as unknown as NormalizedRate;
    expect(goodsRank(klm, "")).toBe(0);
    expect(goodsRank(klm, "DGR")).toBe(1);
  });

  it("no agrupa como «similares» tarifas de categorías distintas", () => {
    const groups = groupBySimilarity([
      rate("a", "AVI", 400),
      rate("b", "DGR", 400),
    ]);
    expect(groups).toHaveLength(2);
  });
});
