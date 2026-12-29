import { describe, expect, it } from "vitest";
import {
  buildConvertBody,
  convertibleCurrencies,
  validateConvert,
} from "./currencyConvert.logic";

const ok = { currency: "USD", amount: 100, date: "2026-12-01" };

describe("validateConvert", () => {
  it("acepta un borrador correcto", () => {
    expect(validateConvert(ok)).toBeNull();
  });
  it("exige moneda distinta del euro", () => {
    expect(validateConvert({ ...ok, currency: "" })).toBe("currency_required");
    expect(validateConvert({ ...ok, currency: "EUR" })).toBe(
      "currency_required",
    );
  });
  it("exige importe positivo", () => {
    expect(validateConvert({ ...ok, amount: null })).toBe("amount_required");
    expect(validateConvert({ ...ok, amount: 0 })).toBe("amount_required");
    expect(validateConvert({ ...ok, amount: -5 })).toBe("amount_required");
  });
  it("exige fecha real", () => {
    expect(validateConvert({ ...ok, date: "" })).toBe("date_required");
    expect(validateConvert({ ...ok, date: "2026-02-30" })).toBe("date_invalid");
  });
});

describe("convertibleCurrencies", () => {
  it("quita euro, repetidas y sin tasa, y ordena", () => {
    const r = convertibleCurrencies([
      { sigla: "usd", nome: "Dólar", rate_per_eur: 1.1 },
      { sigla: "EUR", nome: "Euro", rate_per_eur: 1 },
      { sigla: "GBP", nome: "Libra", rate_per_eur: 0.8 },
      { sigla: "USD", nome: "dup", rate_per_eur: 1.1 },
      { sigla: "JPY", nome: "Yen", rate_per_eur: null },
    ]);
    expect(r.map((x) => x.sigla)).toEqual(["GBP", "USD"]);
  });
});

describe("buildConvertBody", () => {
  it("manda la sigla en mayúsculas", () => {
    expect(buildConvertBody(7, { ...ok, currency: "usd" })).toEqual({
      invoice_id: 7,
      currency: "USD",
      foreign_amount: 100,
      date: "2026-12-01",
    });
  });
});
