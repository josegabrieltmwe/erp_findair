import { describe, expect, it } from "vitest";
import { latestOnly } from "@shared/utils/latestOnly";
import { pickedAddress } from "./addressPick";
import { cargoDateLabel, hasDate } from "./cargoDates";

describe("pickedAddress", () => {
  it("no conserva aeropuerto ni contacto de la dirección anterior", () => {
    const next = pickedAddress(
      { id: 7, dhl_airport: "TMB", cell: "1", mail: "a@b.test", attenzione: "x", tel: "2", prov: "FL" },
      { nome: "kripton", id_paese_iso: "DE", citta: "MUNCHEN" },
    );
    expect(next).toMatchObject({ id: 7, nome: "kripton", id_paese_iso: "DE", citta: "MUNCHEN" });
    for (const k of ["dhl_airport", "cell", "mail", "attenzione", "tel", "prov"] as const) {
      expect(next[k]).toBe("");
    }
  });
});

describe("latestOnly", () => {
  it("solo la última petición sigue vigente", () => {
    const start = latestOnly();
    const first = start();
    const second = start();
    expect(first()).toBe(false);
    expect(second()).toBe(true);
  });
});

describe("fechas de cargo", () => {
  it("la fecha a cero no cuenta como fecha", () => {
    expect(hasDate("0000-00-00 00:00:00")).toBe(false);
    expect(hasDate("0000-00-00")).toBe(false);
    expect(hasDate(null)).toBe(false);
    expect(hasDate("2026-12-03 13:27:07")).toBe(true);
  });

  it("usa el formato del idioma", () => {
    expect(cargoDateLabel("2026-12-03 13:27:07", "es")).toBe("03/12/2026");
    expect(cargoDateLabel("2026-12-03", "de")).toBe("03.12.2026");
    expect(cargoDateLabel("0000-00-00", "es")).toBe("");
  });
});
