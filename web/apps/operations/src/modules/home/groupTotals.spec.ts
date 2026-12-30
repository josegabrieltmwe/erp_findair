import { describe, expect, it } from "vitest";
import { groupTotals } from "@shared/dashboard/today_catalog";

describe("total de grupo de «Hoy»", () => {
  const rows = [
    { tile: {}, value: 3 },
    { tile: { backlog: true }, value: 362 },
    { tile: {}, value: null },
  ];
  it("aparta lo atrasado", () => expect(groupTotals(rows, true)).toEqual({ total: 3, backlog: 362 }));
  it("con las colas apagadas suma todo, como antes", () => expect(groupTotals(rows, false)).toEqual({ total: 365, backlog: 0 }));
});
