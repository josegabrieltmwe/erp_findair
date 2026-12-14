import { describe, expect, it } from "vitest";
import { addressAirport, defaultSearchDate } from "./routeDefaults";

const today = "2026-12-14";

describe("addressAirport", () => {
  it("normaliza y trata «0» como sin aeropuerto", () => {
    expect(addressAirport(" mxp ")).toBe("MXP");
    expect(addressAirport("0")).toBe("");
    expect(addressAirport(null)).toBe("");
  });
});

describe("defaultSearchDate", () => {
  it("usa la fecha de salida cuando no ha pasado", () => {
    expect(defaultSearchDate({ data_sped1: "2026-12-20" }, today)).toBe(
      "2026-12-20",
    );
  });

  it("sin fecha de salida propone el día siguiente al de la expedición", () => {
    const cargo = {
      data_sped0: "2026-12-14 15:54:04",
      data_sped1: "0000-00-00",
    };
    expect(defaultSearchDate(cargo, today)).toBe("2026-12-15");
  });

  it("una expedición antigua propone mañana", () => {
    const cargo = { data_sped0: "2026-10-01", data_sped1: "2026-10-02" };
    expect(defaultSearchDate(cargo, today)).toBe("2026-12-15");
  });
});
