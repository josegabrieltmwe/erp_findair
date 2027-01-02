import { afterEach, describe, expect, it, vi } from "vitest";

const http = vi.hoisted(() => vi.fn());
vi.mock("./http", () => ({ http }));

import { shipmentPricingService } from "./shipment_pricing.service";

const composition = { sale: null, cost: null, comparison: [], margins: null };

describe("composition", () => {
  afterEach(() => {
    vi.useRealTimers();
    http.mockReset();
  });

  it("returns the composition the API answers at once", async () => {
    http.mockResolvedValueOnce({ composition });
    await expect(shipmentPricingService.composition(9, "es")).resolves.toEqual(composition);
    expect(http).toHaveBeenCalledTimes(1);
    expect(http.mock.calls[0][1].query).toEqual({ shipment_id: 9, composition: 1, lang: "ES", async: 1 });
  });

  it("waits for a queued one with the same route", async () => {
    vi.useFakeTimers();
    const waiting = { status: "waiting", request_id: 41, poll_after_ms: 1500 };
    http
      .mockResolvedValueOnce({ totals: {}, ...waiting })
      .mockResolvedValueOnce(waiting)
      .mockResolvedValueOnce({ status: "done", composition });
    const result = shipmentPricingService.composition(9, "es");
    await vi.advanceTimersByTimeAsync(3000);
    await expect(result).resolves.toEqual(composition);
    expect(http.mock.calls[2][1].query).toEqual({ shipment_id: 9, request_id: 41 });
  });
});
