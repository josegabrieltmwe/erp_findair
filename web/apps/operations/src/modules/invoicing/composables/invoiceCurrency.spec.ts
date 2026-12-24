import { describe, expect, it } from "vitest";
import { currencyCodes, formatInvoiceAmount } from "./invoiceCurrency";

describe("invoiceCurrency (H10b)", () => {
  it("EUR siempre primero, sin duplicados ni siglas invalidas", () => {
    expect(currencyCodes([{ sigla: "usd" }, { sigla: "EUR" }, { sigla: "GBP" }, { sigla: "AAAA" }, { sigla: "" }])).toEqual([
      "EUR",
      "GBP",
      "USD",
    ]);
    expect(currencyCodes([])).toEqual(["EUR"]);
  });

  it("formatea con la moneda elegida", () => {
    // D9: sigue el idioma activo y la moneda de la factura; sin moneda, EUR.
    expect(formatInvoiceAmount(12345.5, "USD", "en")).toBe("$12,345.50");
    expect(formatInvoiceAmount(12345.5, "USD", "de").replace(/\u00a0/g, " ")).toBe("12.345,50 $");
    expect(formatInvoiceAmount(1, "", "en")).toBe("€1.00");
  });
});
