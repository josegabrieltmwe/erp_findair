import { describe, it, expect, vi, beforeEach } from "vitest";

const httpMock = vi.fn();
vi.mock("@shipment/services/http", () => ({
  http: (...a: unknown[]) => httpMock(...a),
}));
vi.mock("./http", () => ({ http: (...a: unknown[]) => httpMock(...a) }));
vi.mock("@shared/async/asyncRequest", () => ({ cancelAsyncRequest: vi.fn() }));

import { labelsService } from "./labels.service";

describe("generateCourierLabel con el demonio del API", () => {
  beforeEach(() => {
    httpMock.mockReset();
    vi.useFakeTimers();
  });

  it("devuelve la respuesta tal cual si no hay espera", async () => {
    httpMock.mockResolvedValueOnce({
      success: true,
      data: { master_tracking_number: "AWB1" },
    });
    const r = await labelsService.generateCourierLabel(10);
    expect(r.data?.master_tracking_number).toBe("AWB1");
    expect(httpMock).toHaveBeenCalledTimes(1);
  });

  it("sondea con options.request_id mientras el API responde waiting", async () => {
    httpMock
      .mockResolvedValueOnce({
        success: true,
        data: { status: "waiting", request_id: 77, poll_after_ms: 500 },
      })
      .mockResolvedValueOnce({
        success: true,
        data: { master_tracking_number: "AWB2" },
      });
    const p = labelsService.generateCourierLabel(10);
    await vi.advanceTimersByTimeAsync(600);
    const r = await p;
    expect(r.data?.master_tracking_number).toBe("AWB2");
    expect(httpMock).toHaveBeenCalledTimes(2);
    const second = httpMock.mock.calls[1][1] as {
      body: { options: { request_id?: number } };
    };
    expect(second.body.options.request_id).toBe(77);
    const first = httpMock.mock.calls[0][1] as {
      body: { options: { request_id?: number } };
    };
    expect(first.body.options.request_id).toBeUndefined();
  });
});
