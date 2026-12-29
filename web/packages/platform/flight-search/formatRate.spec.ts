// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { displayCurrency, displaySnapshot } from "../utils/displayCurrency";
import { formatRateAmount, formatRateNumber } from "./flight_search.service";

const row = (code: string, rate: number, decimals: number) => ({ code, name: code, rate, rate_date: "2026-12-29", decimals });
const SNAP = {
  base: "EUR" as const,
  date: "2026-12-29",
  max_age_days: 7,
  count: 3,
  rates: [row("EUR", 1, 2), row("USD", 1.0842, 2), row("JPY", 173.54, 0)],
};

beforeEach(() => {
  displaySnapshot.value = SNAP;
  displayCurrency.value = null;
});
afterEach(() => {
  displaySnapshot.value = null;
  displayCurrency.value = null;
});

describe("importes de tarifa sin moneda de visualización", () => {
  it("siguen igual: código ISO delante y separadores de la moneda", () => {
    expect(formatRateAmount(12345.67, "EUR")).toBe("EUR 12.345,67");
    expect(formatRateAmount(12345.67, "USD")).toBe("USD 12,345.67");
    expect(formatRateNumber(120.5, "GBP")).toBe("120.50");
  });

  it("las monedas sin decimales (JPY, VND) no sacan «,00» y las de tres (JOD) los llevan", () => {
    expect(formatRateAmount(321049, "JPY")).toBe("JPY 321,049");
    expect(formatRateNumber(1234567, "VND")).not.toMatch(/[.,]\d{2}$/);
    expect(formatRateNumber(7.7, "JOD")).toMatch(/7[.,]700$/);
  });
});

describe("con moneda de visualización", () => {
  it("el importe sale convertido, con «≈» y el código de la moneda elegida", () => {
    displayCurrency.value = "USD";
    expect(formatRateAmount(100, "EUR")).toBe("≈ USD 108.42");
    displayCurrency.value = "JPY";
    expect(formatRateAmount(1850, "EUR")).toBe("≈ JPY 321,049");
  });

  it("la línea de debajo (solo número) cuadra con el importe que la nombra", () => {
    displayCurrency.value = "USD";
    expect(formatRateNumber(100, "EUR")).toBe("108.42");
  });

  it("misma moneda, sin tasa o sin snapshot: el importe original", () => {
    displayCurrency.value = "USD";
    expect(formatRateAmount(100, "USD")).toBe("USD 100.00");
    expect(formatRateAmount(5, "XXX")).toBe("XXX 5,00");
    displaySnapshot.value = null;
    expect(formatRateAmount(100, "EUR")).toBe("EUR 100,00");
  });
});
