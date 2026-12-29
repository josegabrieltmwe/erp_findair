// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { createI18n } from "vue-i18n";
import { createVuetify } from "vuetify";
import * as components from "vuetify/components";

vi.mock("../services/http", () => ({ http: vi.fn() }));

import { http } from "../services/http";
import { displayCurrency, displaySnapshot } from "../utils/displayCurrency";
import CurrencySwitcher from "./CurrencySwitcher.vue";
import en from "@/locales/en.json";

const row = (code: string, name: string, rate: number, decimals: number) => ({ code, name, rate, rate_date: "2026-12-29", decimals });
const SNAP = {
  base: "EUR",
  date: "2026-12-29",
  max_age_days: 7,
  count: 4,
  rates: [row("EUR", "Euro", 1, 2), row("GBP", "UK Pounds", 0.85, 2), row("JPY", "Yen", 173.54, 0), row("USD", "US Dollar", 1.0842, 2)],
};
const mockHttp = http as unknown as ReturnType<typeof vi.fn>;
const i18n = createI18n({ legacy: false, locale: "en", messages: { en: en as never } });

function mountSwitcher() {
  return mount(CurrencySwitcher, { attachTo: document.body, global: { plugins: [i18n, createVuetify({ components })] } });
}
const options = () => [...document.querySelectorAll<HTMLElement>('[data-testid="currency-option"]')];
const option = (code: string) => options().find((o) => o.dataset.currency === code)!;

beforeEach(() => {
  displayCurrency.value = null;
  displaySnapshot.value = null;
  sessionStorage.clear();
  mockHttp.mockReset();
  mockHttp.mockResolvedValue({ success: true, data: SNAP });
});
afterEach(() => {
  document.body.innerHTML = "";
});

describe("selector de moneda de visualización", () => {
  it("por defecto es «moneda original» y al abrirlo lista las monedas con tasa y su bandera", async () => {
    const w = mountSwitcher();
    expect(w.find('[data-testid="currency-trigger"]').text()).toContain("Original currency");
    expect(w.find('[data-testid="currency-info"]').exists()).toBe(false);
    await w.find('[data-testid="currency-trigger"]').trigger("click");
    await flushPromises();
    expect(options().map((o) => o.dataset.currency)).toEqual(["", "EUR", "GBP", "JPY", "USD"]);
    expect(option("").getAttribute("aria-selected")).toBe("true");
    expect(option("GBP").textContent).toContain("🇬🇧");
    expect(option("EUR").textContent).toContain("🇪🇺");
    w.unmount();
  });

  it("elegir USD lo activa, lo marca y cierra el menú; «original» lo desactiva", async () => {
    const w = mountSwitcher();
    await w.find('[data-testid="currency-trigger"]').trigger("click");
    await flushPromises();
    option("USD").click();
    await flushPromises();
    expect(displayCurrency.value).toBe("USD");
    expect(document.querySelectorAll('[data-testid="currency-option"]')).toHaveLength(0);
    expect(w.find('[data-testid="currency-trigger"]').text()).toContain("USD");
    await w.find('[data-testid="currency-trigger"]').trigger("click");
    await flushPromises();
    expect(option("USD").getAttribute("aria-selected")).toBe("true");
    option("").click();
    await flushPromises();
    expect(displayCurrency.value).toBeNull();
    w.unmount();
  });

  it("la tasa va en un icono (i) con burbuja, no en el menú, y se cierra con Escape", async () => {
    const w = mountSwitcher();
    await w.find('[data-testid="currency-trigger"]').trigger("click");
    await flushPromises();
    option("JPY").click();
    await flushPromises();
    expect(document.querySelector('[data-testid="currency-note"]')).toBeNull();
    const info = w.find('[data-testid="currency-info"]');
    expect(info.attributes("aria-expanded")).toBe("false");
    await info.trigger("click");
    const note = document.querySelector('[data-testid="currency-note"]')!;
    expect(note.getAttribute("role")).toBe("tooltip");
    expect(note.textContent).toContain("1 EUR = 173.5400 JPY");
    expect(note.textContent).toContain("Invoices and payments stay in the original currency");
    await info.trigger("keydown", { key: "Escape" });
    expect(document.querySelector('[data-testid="currency-note"]')).toBeNull();
    w.unmount();
  });

  it("sin tasas utilizables avisa y no cambia la moneda", async () => {
    mockHttp.mockResolvedValue({ success: true, data: { base: "EUR", rates: [] } });
    const w = mountSwitcher();
    await w.find('[data-testid="currency-trigger"]').trigger("click");
    await flushPromises();
    expect(options().map((o) => o.dataset.currency)).toEqual([""]);
    w.unmount();
  });
});
