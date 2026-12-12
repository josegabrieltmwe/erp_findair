import { beforeEach, describe, expect, it, vi } from "vitest";

const http = vi.fn();
vi.mock("@cargo/services/http", () => ({
  http: (...a: unknown[]) => http(...a),
}));

import { terminalAddressService } from "@cargo/services/terminal_address.service";

const fields = {
  nome: "Etihad Cargo",
  address: "Airport Rd",
  cap: "",
  citta: "Abu Dhabi",
  prov: "AZ",
  iso_paese: "AE",
  tel: "",
};

describe("terminalAddressService", () => {
  beforeEach(() => http.mockReset());

  it("suggest devuelve la fuente y los datos de Google sin envoltorio", async () => {
    http.mockResolvedValue({
      data: {
        source: "google",
        confidence: "high",
        place_id: "ChIJ1",
        maps_url: "https://www.google.com/maps/place/?q=place_id:ChIJ1",
        distance_km: 2.1,
        suggestion: fields,
      },
    });
    const r = await terminalAddressService.suggest("AUH");
    expect(r.source).toBe("google");
    expect(r.distance_km).toBe(2.1);
    expect(http).toHaveBeenCalledWith(
      "/api_terminals_address_suggest",
      expect.objectContaining({ body: { action: "suggest", sigla: "AUH" } }),
    );
  });

  it("accept envía el origen y el place_id para la auditoría", async () => {
    http.mockResolvedValue({});
    await terminalAddressService.accept("AUH", fields, {
      source: "google",
      place_id: "ChIJ1",
    });
    expect(http.mock.calls[0][1].body).toMatchObject({
      action: "accept",
      sigla: "AUH",
      source: "google",
      place_id: "ChIJ1",
    });
  });

  it("accept sin origen no envía source ni place_id", async () => {
    http.mockResolvedValue({});
    await terminalAddressService.accept("AUH", fields);
    expect(http.mock.calls[0][1].body).not.toHaveProperty("source");
    expect(http.mock.calls[0][1].body).not.toHaveProperty("place_id");
  });
});
