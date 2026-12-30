// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../services/http", () => ({ http: vi.fn() }));

import { http } from "../services/http";
import {
  convertAmount,
  displayCurrency,
  displayedAmount,
  displaySnapshot,
  loadDisplayRates,
  phpRound,
  restoreDisplayCurrency,
  setDisplayCurrency,
  type DisplaySnapshot,
} from "./displayCurrency";

const row = (code: string, rate: number, decimals: number) => ({ code, name: code, rate, rate_date: "2026-12-29", decimals });
const SNAP: DisplaySnapshot = {
  base: "EUR",
  date: "2026-12-29",
  max_age_days: 7,
  count: 4,
  rates: [row("EUR", 1, 2), row("USD", 1.0842, 2), row("JPY", 173.54, 0), row("JOD", 0.77, 3)],
};
const mockHttp = http as unknown as ReturnType<typeof vi.fn>;

beforeEach(() => {
  displayCurrency.value = null;
  displaySnapshot.value = null;
  sessionStorage.clear();
  mockHttp.mockReset();
});
afterEach(() => vi.useRealTimers());

describe("conversión de visualización (paridad con Display_Rates_Service)", () => {
  it("redondea mitad alejándose de cero, también con binarios inexactos", () => {
    expect(phpRound(1.005, 2)).toBe(1.01);
    expect(phpRound(2.5, 0)).toBe(3);
    expect(phpRound(-2.5, 0)).toBe(-3);
    expect(phpRound(1.955, 2)).toBe(1.96);
  });

  it("EUR → USD con 2 decimales, JPY sin decimales y JOD con tres", () => {
    expect(convertAmount(100, "EUR", "USD", SNAP)).toBe(108.42);
    expect(convertAmount(1850, "EUR", "JPY", SNAP)).toBe(321049);
    expect(convertAmount(10, "EUR", "JOD", SNAP)).toBe(7.7);
    expect(convertAmount(1, "EUR", "JPY", SNAP)).toBe(174);
  });

  it("ida y vuelta entre dos monedas no EUR y sin tasa devuelve null, nunca paridad", () => {
    expect(convertAmount(321049, "JPY", "USD", SNAP)).toBe(2005.77);
    expect(convertAmount(5, "EUR", "XXX", SNAP)).toBeNull();
    expect(convertAmount(5, "XXX", "USD", SNAP)).toBeNull();
    expect(convertAmount(Number.NaN, "EUR", "USD", SNAP)).toBeNull();
    expect(convertAmount(5, "EUR", "USD", null)).toBeNull();
  });
});

describe("displayedAmount", () => {
  it("sin moneda elegida o con la misma no convierte", () => {
    displaySnapshot.value = SNAP;
    expect(displayedAmount(100, "EUR")).toBeNull();
    displayCurrency.value = "USD";
    expect(displayedAmount(100, "USD")).toBeNull();
    expect(displayedAmount(100, "")).toBeNull();
  });

  it("convierte desde cualquier moneda con tasa y da los decimales del destino", () => {
    displaySnapshot.value = SNAP;
    displayCurrency.value = "JPY";
    expect(displayedAmount(1850, "EUR")).toEqual({ amount: 321049, currency: "JPY", decimals: 0 });
    expect(displayedAmount(100, "USD")?.currency).toBe("JPY");
  });

  it("origen sin tasa: no convierte (el llamador pinta el original)", () => {
    displaySnapshot.value = SNAP;
    displayCurrency.value = "USD";
    expect(displayedAmount(10, "XXX")).toBeNull();
  });
});

describe("carga y elección", () => {
  it("setDisplayCurrency carga el snapshot, activa la moneda y la recuerda en la pestaña", async () => {
    mockHttp.mockResolvedValue({ success: true, data: SNAP });
    expect(await setDisplayCurrency("usd")).toBe(true);
    expect(displayCurrency.value).toBe("USD");
    expect(sessionStorage.getItem("tmwe_display_currency")).toBe("USD");
    expect(mockHttp).toHaveBeenCalledWith("/api_currency_display_rates");
  });

  it("moneda sin tasa o snapshot inválido: no cambia nada", async () => {
    mockHttp.mockResolvedValue({ success: true, data: SNAP });
    expect(await setDisplayCurrency("ZZZ")).toBe(false);
    expect(displayCurrency.value).toBeNull();
    displaySnapshot.value = null;
    mockHttp.mockResolvedValue({ success: true, data: { base: "EUR", rates: [row("USD", 1.08, 2)] } });
    expect(await loadDisplayRates(true)).toBe(false);
    mockHttp.mockRejectedValue(new Error("boom"));
    expect(await loadDisplayRates(true)).toBe(false);
  });

  it("vuelve a la original con null y borra lo recordado", async () => {
    mockHttp.mockResolvedValue({ success: true, data: SNAP });
    await setDisplayCurrency("USD");
    expect(await setDisplayCurrency(null)).toBe(true);
    expect(displayCurrency.value).toBeNull();
    expect(sessionStorage.getItem("tmwe_display_currency")).toBeNull();
  });

  it("el snapshot se reutiliza durante media hora", async () => {
    mockHttp.mockResolvedValue({ success: true, data: SNAP });
    await loadDisplayRates(true);
    await loadDisplayRates();
    expect(mockHttp).toHaveBeenCalledTimes(1);
  });

  it("restoreDisplayCurrency recupera la elección de la pestaña", async () => {
    sessionStorage.setItem("tmwe_display_currency", "JPY");
    mockHttp.mockResolvedValue({ success: true, data: SNAP });
    await restoreDisplayCurrency();
    expect(displayCurrency.value).toBe("JPY");
  });
});

describe('minorToMajor', () => {
  it('usa los decimales de cada divisa', async () => {
    const { minorToMajor } = await import('./displayCurrencyCore');
    expect(minorToMajor(1234, 'EUR')).toBe(12.34);
    expect(minorToMajor(1234, 'JPY')).toBe(1234);
    expect(minorToMajor(1234, 'VND')).toBe(1234);
    expect(minorToMajor(1234, 'JOD')).toBe(1.234);
    expect(minorToMajor(500, null)).toBe(5);
  });
});
