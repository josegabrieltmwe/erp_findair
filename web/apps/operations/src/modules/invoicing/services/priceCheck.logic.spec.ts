import { describe, expect, it } from "vitest";
import {
  POLL_MAX_WAIT_MS,
  canEmitWith,
  customerState,
  percent,
  pollGiveUp,
  undecidedTotal,
} from "./priceCheck.logic";
import type { CustomerCheck, PriceCheckRun } from "./priceCheck.service";

const customer = (
  id: number,
  over: Partial<CustomerCheck> = {},
): CustomerCheck => ({
  customer_id: id,
  total: 3,
  pending: 0,
  changed: 0,
  undecided: 0,
  stale: 0,
  zero_amount: 0,
  no_price: 0,
  ...over,
});

const run = (over: Partial<PriceCheckRun> = {}): PriceCheckRun => ({
  run_id: 1,
  status: "READY",
  total: 10,
  done: 10,
  by_status: {},
  customers: [
    customer(1),
    customer(2, { undecided: 2, changed: 2 }),
    customer(3, { pending: 1 }),
    customer(4, { stale: 1 }),
    customer(5, { changed: 1 }),
  ],
  increase: 0,
  decrease: 0,
  stalled: false,
  poll_after_ms: 2000,
  ...over,
});

describe("revisión de precios", () => {
  it("clasifica a cada cliente como lo hará el servidor", () => {
    expect([1, 2, 3, 4, 5, 9].map((id) => customerState(run(), id))).toEqual([
      "ok",
      "undecided",
      "running",
      "stale",
      "ok",
      "missing",
    ]);
  });

  it("solo deja emitir si todos los marcados están al día", () => {
    expect(canEmitWith(run(), [1, 5])).toBe(true);
    expect(canEmitWith(run(), [1, 2])).toBe(false);
    expect(canEmitWith(run(), [9])).toBe(false);
    expect(canEmitWith(run({ status: "EXPIRED" }), [1])).toBe(false);
    expect(canEmitWith(null, [1])).toBe(false);
  });

  it("permite emitir clientes terminados mientras otros se calculan", () => {
    expect(canEmitWith(run({ status: "RUNNING" }), [1])).toBe(true);
  });

  it("se rinde por errores seguidos o por tiempo", () => {
    expect(pollGiveUp(1000, 4)).toBeNull();
    expect(pollGiveUp(1000, 5)).toBe("errors");
    expect(pollGiveUp(POLL_MAX_WAIT_MS + 1, 0)).toBe("timeout");
  });

  it("resume avance y variaciones pendientes", () => {
    expect(percent(run({ done: 3, total: 8 }))).toBe(37);
    expect(percent(null)).toBe(0);
    expect(undecidedTotal(run())).toBe(2);
  });
});
