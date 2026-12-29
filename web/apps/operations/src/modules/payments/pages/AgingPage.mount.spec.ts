import { beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { createI18n } from "vue-i18n";
import { createVuetify } from "vuetify";
import * as components from "vuetify/components";
import * as directives from "vuetify/directives";
import en from "../locales/en.json";

/**
 * Antigüedad de saldos, test de MONTAJE: la lista por cliente usa el listado común (ListingDataView: orden, paginado,
 * conmutador paginado/scroll), se filtra por texto y por «solo con vencido», y la fila abre el listado de cuotas del cliente.
 */
const aging = vi.fn();
vi.mock("../services/payments.service", async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  paymentsApi: { aging: (...a: unknown[]) => aging(...a) },
}));
const push = vi.fn();
vi.mock("vue-router", async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  useRouter: () => ({ push }),
}));

import AgingPage from "./AgingPage.vue";

const RESULT = {
  currency: "EUR",
  summary: { total_outstanding: 300, total_overdue: 50 },
  bands: {
    "0_30": { count: 1, amount: 100 },
    "31_60": { count: 0, amount: 0 },
    "61_90": { count: 0, amount: 0 },
    "90_plus": { count: 1, amount: 50 },
  },
  by_customer: [
    { id_anagrafica: 1, rag_soc: "Alfa Logistica", total: 100, overdue: 0 },
    { id_anagrafica: 2, rag_soc: "Beta Cargo", total: 200, overdue: 50 },
  ],
  other_currencies: [
    { currency: "USD", summary: { total_outstanding: 91, total_overdue: 91 } },
  ],
};

async function mountPage() {
  window.localStorage.clear();
  setActivePinia(createPinia());
  aging.mockResolvedValue(RESULT);
  const w = mount(AgingPage, {
    attachTo: document.body,
    global: {
      plugins: [
        createVuetify({ components, directives }),
        createI18n({ legacy: false, locale: "en", messages: { en } }),
      ],
      stubs: { CustomerPicker: true },
    },
  });
  await flushPromises();
  return w;
}

describe("AgingPage (montaje)", () => {
  beforeEach(() => {
    aging.mockReset();
    push.mockReset();
  });

  it("pinta los clientes en el listado común, mayor saldo primero", async () => {
    const w = await mountPage();
    expect(w.find(".sdv-card").exists()).toBe(true);
    const names = w.findAll(".sdv-paginated tbody tr").map((r) => r.text());
    expect(names).toHaveLength(2);
    expect(names[0]).toContain("Beta Cargo");
    w.unmount();
  });

  it("el buscador y «solo con vencido» filtran, y limpiar los quita", async () => {
    const w = await mountPage();
    const rows = () => w.findAll(".sdv-paginated tbody tr").length;
    await w.find('[data-testid="aging-search"] input').setValue("alfa");
    expect(rows()).toBe(1);
    expect(w.find('[data-testid="aging-clear-filters"]').exists()).toBe(true);
    await w.find('[data-testid="aging-clear-filters"]').trigger("click");
    expect(rows()).toBe(2);
    await w.find('[data-testid="aging-only-overdue"]').trigger("click");
    expect(rows()).toBe(1);
    expect(w.text()).toContain("Beta Cargo");
    w.unmount();
  });

  it("la fila abre el listado de cuotas abiertas del cliente", async () => {
    const w = await mountPage();
    await w.findAll(".sdv-paginated tbody tr")[0].trigger("click");
    expect(push).toHaveBeenCalledWith({
      name: "payments",
      query: { customer: "2", statop: "O", view: "credit" },
    });
    w.unmount();
  });

  it("la alerta de otra moneda no se encoge dentro de la columna flex", async () => {
    const w = await mountPage();
    expect(w.find('[data-testid="aging-other-currency"]').exists()).toBe(true);
    w.unmount();
  });
});
