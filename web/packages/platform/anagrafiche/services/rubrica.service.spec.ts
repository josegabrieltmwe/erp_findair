import { describe, expect, it, vi } from "vitest";
import { createRubricaService } from "./rubrica.service";

describe("búsqueda en la rúbrica", () => {
  it("no activa el modal global de procesando (robaría el foco al buscador)", async () => {
    const http = vi.fn().mockResolvedValue([]);
    await createRubricaService(http as never).search({ text: "s" });
    expect(http).toHaveBeenCalledWith(
      "/rubrica_search",
      expect.objectContaining({ headers: { "X-Busy": "off" } }),
    );
  });
});
