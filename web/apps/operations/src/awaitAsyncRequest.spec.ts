import { describe, expect, it, vi } from "vitest";

const httpMock = vi.fn();
vi.mock("@shared/anagrafiche/services/http", () => ({ http: (...a: unknown[]) => httpMock(...a) }));
vi.mock("../../../packages/platform/anagrafiche/services/http", () => ({ http: (...a: unknown[]) => httpMock(...a) }));

import { awaitAsyncRequest } from "@shared/async/awaitAsyncRequest";

// Recálculo de precio exprés con coste vivo: el consumidor escribe el importe y la SPA solo espera su estado final.
describe("awaitAsyncRequest", () => {
  it("sondea api_async_request hasta que deja de estar en curso y devuelve el estado final", async () => {
    vi.useFakeTimers();
    httpMock.mockReset();
    httpMock
      .mockResolvedValueOnce({ request_id: 7, status: "waiting", poll_after_ms: 500 })
      .mockResolvedValueOnce({ request_id: 7, status: "done", error_code: null });
    const p = awaitAsyncRequest(7, 500);
    await vi.runAllTimersAsync();
    const state = await p;
    expect(state.status).toBe("done");
    expect(httpMock).toHaveBeenCalledTimes(2);
    expect(httpMock.mock.calls[0][1]).toMatchObject({ method: "GET", query: { request_id: 7 } });
    vi.useRealTimers();
  });

  it("devuelve el motivo cuando el recálculo no consiguió el coste", async () => {
    vi.useFakeTimers();
    httpMock.mockReset();
    httpMock.mockResolvedValueOnce({ request_id: 8, status: "failed", error_code: "COST_UNAVAILABLE" });
    const p = awaitAsyncRequest(8, 500);
    await vi.runAllTimersAsync();
    expect(await p).toMatchObject({ status: "failed", error_code: "COST_UNAVAILABLE" });
    vi.useRealTimers();
  });
});
