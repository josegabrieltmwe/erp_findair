import { describe, expect, it } from "vitest";
import {
  buildInstallmentBody,
  scheduleGap,
  validateInstallment,
} from "./installmentModel";

describe("validateInstallment", () => {
  const ok = { scadenza: "2027-01-31", importo: 50 };
  it("acepta una cuota correcta", () => {
    expect(validateInstallment(ok, 100)).toBeNull();
  });
  it("exige fecha válida", () => {
    expect(validateInstallment({ ...ok, scadenza: "" }, 100)).toBe(
      "date_required",
    );
    expect(validateInstallment({ ...ok, scadenza: "2027-02-30" }, 100)).toBe(
      "date_invalid",
    );
    expect(validateInstallment({ ...ok, scadenza: "31/01/2027" }, 100)).toBe(
      "date_invalid",
    );
  });
  it("exige importe distinto de cero", () => {
    expect(validateInstallment({ ...ok, importo: null }, 100)).toBe(
      "amount_required",
    );
    expect(validateInstallment({ ...ok, importo: 0 }, 100)).toBe("amount_zero");
  });
  it("el signo sigue al total de la factura (abonos negativos)", () => {
    expect(validateInstallment({ ...ok, importo: -10 }, 100)).toBe(
      "sign_mismatch",
    );
    expect(validateInstallment({ ...ok, importo: 10 }, -100)).toBe(
      "sign_mismatch",
    );
    expect(validateInstallment({ ...ok, importo: -10 }, -100)).toBeNull();
  });
});

describe("buildInstallmentBody", () => {
  it("redondea y solo manda el método si hay", () => {
    expect(
      buildInstallmentBody(
        { scadenza: "2027-01-31", importo: 10.005 },
        { id_fattura: 5 },
      ),
    ).toEqual({ id_fattura: 5, importo: 10.01, scadenza: "2027-01-31" });
    expect(
      buildInstallmentBody(
        { scadenza: "2027-01-31", importo: 5, id_pagam_metodi: 3 },
        { id: 9 },
      ),
    ).toEqual({
      id: 9,
      importo: 5,
      scadenza: "2027-01-31",
      id_pagam_metodi: 3,
    });
  });
});

describe("scheduleGap", () => {
  it("0 si cuadra, aunque sea por céntimos de redondeo", () => {
    expect(scheduleGap(100, [{ importo: 33.33 }, { importo: "66.67" }])).toBe(
      0,
    );
  });
  it("positivo si falta repartir y negativo si se pasa", () => {
    expect(scheduleGap(100, [{ importo: 40 }])).toBe(60);
    expect(scheduleGap(100, [{ importo: 70 }, { importo: 50 }])).toBe(-20);
    expect(scheduleGap(100, [])).toBe(100);
  });
});
