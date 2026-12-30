import { beforeEach, describe, expect, it, vi } from "vitest";

const httpMock = vi.fn();
vi.mock("@shared/anagrafiche/services/http", () => ({
  http: (...a: unknown[]) => httpMock(...a),
}));

import { messageHistoryService } from "./messageHistory.service";

describe("messageHistoryService", () => {
  beforeEach(() => httpMock.mockReset().mockResolvedValue({ success: true }));

  it("omite los filtros vacíos al listar", async () => {
    await messageHistoryService.list({ tipo: "", metodo: "M", page: 2, limit: 25 });
    expect(httpMock).toHaveBeenCalledWith("/api_docsstory_crud", {
      query: { metodo: "M", page: 2, limit: 25 },
    });
  });

  it("reenvía por POST con el id", async () => {
    await messageHistoryService.resend(7);
    expect(httpMock).toHaveBeenCalledWith("/api_docsstory_resend", {
      method: "POST",
      body: { id: 7 },
    });
  });
});
