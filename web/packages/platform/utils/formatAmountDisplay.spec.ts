// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { formatAmount, formatAmountDisplay, formatAmountWithEquivalent, originalAmountTitle } from "./format";
import { displayCurrency, displaySnapshot } from "./displayCurrencyCore";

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

describe("formatAmountDisplay (solo pantallas de lectura)", () => {
  it("sin moneda elegida devuelve exactamente lo mismo que formatAmount", () => {
    expect(formatAmountDisplay(1234.5, "EUR", "es")).toBe(formatAmount(1234.5, "EUR", "es"));
    expect(originalAmountTitle(1234.5, "EUR", "es")).toBe("");
  });

  it("con moneda elegida convierte con «≈» y los decimales de la moneda", () => {
    displayCurrency.value = "USD";
    expect(formatAmountDisplay(100, "EUR", "en")).toBe("≈ " + formatAmount(108.42, "USD", "en"));
    displayCurrency.value = "JPY";
    expect(formatAmountDisplay(1850, "EUR", "en")).toBe("≈ " + formatAmount(321049, "JPY", "en"));
    expect(formatAmountDisplay(1850, "EUR", "en")).not.toMatch(/\.\d\d$/);
  });

  it("el título conserva el importe original", () => {
    displayCurrency.value = "USD";
    expect(originalAmountTitle(100, "EUR", "en")).toBe(formatAmount(100, "EUR", "en"));
  });

  it("misma moneda, sin tasa o sin moneda en el importe: no se convierte", () => {
    displayCurrency.value = "USD";
    expect(formatAmountDisplay(100, "USD", "en")).toBe(formatAmount(100, "USD", "en"));
    expect(formatAmountDisplay(5, "XXX", "en")).toBe(formatAmount(5, "XXX", "en"));
    expect(formatAmountDisplay(5, undefined, "en")).toBe(formatAmount(5, undefined, "en"));
    // un importe vacío en EUR es 0 y también se convierte (≈ $0.00): no hay valores «sin moneda» que proteger
    expect(formatAmountDisplay(null, "EUR", "en")).toBe("≈ " + formatAmount(0, "USD", "en"));
  });

  it("nunca toca formatAmount: facturas y cobros siguen en su moneda", () => {
    displayCurrency.value = "JPY";
    expect(formatAmount(100, "EUR", "en")).not.toContain("≈");
    expect(formatAmount(100, "EUR", "en")).toContain("€");
  });
});

describe("formatAmountWithEquivalent (totales por moneda: real + equivalencia)", () => {
  it("sin moneda elegida es el importe real, igual que formatAmount", () => {
    expect(formatAmountWithEquivalent(1234.5, "USD", "en")).toBe(formatAmount(1234.5, "USD", "en"));
  });

  it("con moneda elegida añade «(≈ …)» detrás del importe real, que sigue visible", () => {
    displayCurrency.value = "JPY";
    const text = formatAmountWithEquivalent(100, "EUR", "en");
    expect(text).toBe(`${formatAmount(100, "EUR", "en")} (≈ ${formatAmount(17354, "JPY", "en")})`);
    expect(text.startsWith(formatAmount(100, "EUR", "en"))).toBe(true);
  });

  it("si la moneda del total es la elegida, o no hay tasa, no añade nada", () => {
    displayCurrency.value = "USD";
    expect(formatAmountWithEquivalent(50, "USD", "en")).toBe(formatAmount(50, "USD", "en"));
    expect(formatAmountWithEquivalent(50, "XXX", "en")).toBe(formatAmount(50, "XXX", "en"));
  });
});
