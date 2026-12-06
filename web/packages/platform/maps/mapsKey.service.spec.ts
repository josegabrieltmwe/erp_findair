import { describe, expect, it, vi } from "vitest";
import { createMapsKeyService } from "./mapsKey.service";

describe("clave de Google Maps JS", () => {
  it("pide la clave una sola vez y la reutiliza", async () => {
    const http = vi.fn().mockResolvedValue({ success: true, api_key: " KEY " });
    const svc = createMapsKeyService(http as never);
    expect(await svc.get()).toBe("KEY");
    expect(await svc.get()).toBe("KEY");
    expect(http).toHaveBeenCalledTimes(1);
    expect(http).toHaveBeenCalledWith("/maps_javascript_api_key");
  });

  it("un fallo no se cachea: el siguiente intento vuelve a pedirla", async () => {
    const http = vi
      .fn()
      .mockRejectedValueOnce(new Error("boom"))
      .mockResolvedValueOnce({ api_key: "K2" });
    const svc = createMapsKeyService(http as never);
    await expect(svc.get()).rejects.toThrow("boom");
    expect(await svc.get()).toBe("K2");
  });

  it("una clave vacía no se cachea", async () => {
    const http = vi
      .fn()
      .mockResolvedValueOnce({ api_key: "" })
      .mockResolvedValueOnce({ api_key: "K3" });
    const svc = createMapsKeyService(http as never);
    expect(await svc.get()).toBe("");
    await Promise.resolve();
    expect(await svc.get()).toBe("K3");
  });
});
