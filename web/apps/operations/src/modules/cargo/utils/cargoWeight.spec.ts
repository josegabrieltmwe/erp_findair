import { describe, expect, it } from "vitest";
import { cargoWeightKg } from "./cargoWeight";

describe("cargoWeightKg", () => {
  it("usa peso cuando está rellenado", () => {
    expect(cargoWeightKg({ peso: "130", peso_reale: "100" }, [])).toBe(130);
  });
  it("cae a peso_reale cuando peso es 0 (cargo creado en el legado)", () => {
    expect(cargoWeightKg({ peso: "0.0000", peso_reale: "10.0000" }, [])).toBe(
      10,
    );
  });
  it("cae a la suma de los bultos cuando no hay ningún peso en el cargo", () => {
    expect(
      cargoWeightKg({ peso: "0", peso_reale: "0" }, [
        { peso: "7" },
        { peso: "3.5" },
      ]),
    ).toBe(10.5);
  });
  it("devuelve 0 sin datos y no falla con null", () => {
    expect(cargoWeightKg(null, null)).toBe(0);
    expect(
      cargoWeightKg({ peso: "", peso_reale: undefined }, [{ peso: "abc" }]),
    ).toBe(0);
  });
});
