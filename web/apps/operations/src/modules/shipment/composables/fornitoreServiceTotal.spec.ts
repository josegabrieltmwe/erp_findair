import { describe, expect, it } from "vitest";
import { fornitoreServiceTotal } from "./fornitoreServiceTotal";

describe("fornitoreServiceTotal", () => {
  it("suma coste neto y carburante (DHL Express Domestic del envio 1001092994)", () => {
    expect(fornitoreServiceTotal({ cost: 340.62, fuel_surcharge: 23.84 })).toBe(
      364.46,
    );
  });

  it("sin carburante el total es el coste", () => {
    expect(fornitoreServiceTotal({ cost: 100 })).toBe(100);
    expect(fornitoreServiceTotal({ cost: 100, fuel_surcharge: null })).toBe(
      100,
    );
  });

  it("evita errores de coma flotante", () => {
    expect(fornitoreServiceTotal({ cost: 0.1, fuel_surcharge: 0.2 })).toBe(0.3);
  });

  it("sin datos devuelve 0", () => {
    expect(fornitoreServiceTotal({})).toBe(0);
  });
});
