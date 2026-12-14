import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POLL_RETRY, isTransientError, withPollRetry } from "./pollRetry";

const httpError = (status: number) => Object.assign(new Error(`HTTP ${status}`), { status });

describe("withPollRetry", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("sigue consultando tras un corte, un 429 o un 502", async () => {
    const request = vi
      .fn()
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockRejectedValueOnce(httpError(429))
      .mockRejectedValueOnce(httpError(502))
      .mockResolvedValue("ok");

    const out = withPollRetry(request);
    await vi.runAllTimersAsync();

    await expect(out).resolves.toBe("ok");
    expect(request).toHaveBeenCalledTimes(4);
  });

  it("no reintenta lo que no se va a arreglar solo", async () => {
    for (const status of [401, 403, 404]) {
      const request = vi.fn().mockRejectedValue(httpError(status));
      await expect(withPollRetry(request)).rejects.toThrow(`HTTP ${status}`);
      expect(request).toHaveBeenCalledTimes(1);
    }
    expect(isTransientError(Object.assign(new Error("x"), { name: "AbortError" }))).toBe(false);
  });

  it("se rinde tras el máximo de fallos seguidos", async () => {
    const request = vi.fn().mockRejectedValue(httpError(503));

    const out = expect(withPollRetry(request)).rejects.toThrow("HTTP 503");
    await vi.runAllTimersAsync();

    await out;
    expect(request).toHaveBeenCalledTimes(POLL_RETRY.maxConsecutive + 1);
  });
});
