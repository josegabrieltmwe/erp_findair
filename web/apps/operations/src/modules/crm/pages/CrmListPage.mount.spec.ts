import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { createI18n } from "vue-i18n";
import { createMemoryHistory, createRouter } from "vue-router";
import { createVuetify } from "vuetify";
import * as components from "vuetify/components";
import * as directives from "vuetify/directives";

const list = vi.fn();
vi.mock("../services/crm.service", () => ({
  crmService: {
    list: (...args: unknown[]) => list(...args),
    listTypes: vi.fn(async () => []),
    remove: vi.fn(async () => undefined),
  },
}));

import CrmListPage from "./CrmListPage.vue";

/**
 * El listado de casos CRM usa el listado estándar (ListingDataView) y no una tabla propia: cabecera
 * fija, paginador y scroll interno comunes, y los textos largos cortados en una línea (tooltip con el
 * texto completo) para que «Descripción» no empuje el resto de columnas fuera de la tabla.
 */

const LONG = "x".repeat(300);
const rows = [
  {
    id: 10380,
    id_anagrafica: 1,
    cliente_rag_soc: "Luiz",
    oggetto: "please",
    descriz: "take a look",
    data_open: "2023-05-29 00:00:00",
    data_next: null,
    stato_pratica: "A",
    sender_name: "Luiz",
    nome: "",
  },
  {
    id: 10464,
    id_anagrafica: 2,
    cliente_rag_soc: "Italiano Vero LLC",
    oggetto: "",
    descriz: LONG,
    data_open: "2023-07-07 00:00:00",
    data_next: null,
    stato_pratica: "A",
    sender_name: "",
    nome: "Ester Alessi",
  },
];

const vuetify = createVuetify({ components, directives });
let wrapper: VueWrapper | null = null;

async function open_page() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/crm", name: "crm-list", component: { template: "<div />" } },
      {
        path: "/crm/:id",
        name: "crm-detail",
        component: { template: "<div />" },
      },
    ],
  });
  await router.push("/crm");
  const i18n = createI18n({
    legacy: false,
    locale: "en",
    fallbackLocale: "en",
    messages: { en: {} },
    missingWarn: false,
    fallbackWarn: false,
  });
  wrapper = mount(CrmListPage, {
    attachTo: document.body,
    global: { plugins: [vuetify, i18n, router] },
  });
  await flushPromises();
  return { w: wrapper, router };
}

beforeEach(() => {
  setActivePinia(createPinia());
  list.mockReset();
  list.mockResolvedValue({ items: rows, total: 155, page: 1, limit: 25 });
});

afterEach(() => {
  wrapper?.unmount();
  wrapper = null;
  vi.unstubAllGlobals();
});

describe("CrmListPage: listado estándar", () => {
  it("pinta las filas con el listado compartido (ListingDataView)", async () => {
    const { w } = await open_page();
    expect(w.find(".sdv-card").exists()).toBe(true);
    expect(w.findAll(".sdv-card tbody tr")).toHaveLength(2);
  });

  it("corta los textos largos en una línea y deja el texto completo en el tooltip", async () => {
    const { w } = await open_page();
    const descr = w.findAll(".crm-cell--descr");
    expect(descr).toHaveLength(2);
    expect(descr[1].attributes("title")).toBe(LONG);
    // Sin asunto ni nada que mostrar, la fila cae al descriz recortado y no queda en blanco.
    expect(w.findAll(".crm-cell--subject")[1].text()).toBe(
      `${"x".repeat(77)}…`,
    );
  });

  it("muestra el contacto (remitente o nombre) y el cliente", async () => {
    const { w } = await open_page();
    const contacts = w.findAll(".crm-cell--contact").map((c) => c.text());
    expect(contacts).toEqual(["Luiz", "Ester Alessi"]);
    expect(w.findAll(".crm-cell--client").map((c) => c.text())).toEqual([
      "Luiz",
      "Italiano Vero LLC",
    ]);
  });

  it("pulsar una fila abre el detalle del caso", async () => {
    const { w, router } = await open_page();
    await w.findAll(".sdv-card tbody tr")[0].trigger("click");
    await vi.waitFor(() =>
      expect(router.currentRoute.value.name).toBe("crm-detail"),
    );
    expect(router.currentRoute.value.params.id).toBe("10380");
  });

  it("el botón de borrar pide confirmación y no abre el detalle", async () => {
    const confirm = vi.fn(() => false);
    vi.stubGlobal("confirm", confirm);
    const { w, router } = await open_page();
    await w.findAll(".sdv-card tbody tr")[0].find("button").trigger("click");
    await flushPromises();
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(router.currentRoute.value.name).toBe("crm-list");
  });

  it("ordenar por una columna recarga una sola vez desde la página 1 con esa clave", async () => {
    const { w } = await open_page();
    list.mockClear();
    const th = w
      .findAll(".sdv-card thead th")
      .find((h) => h.text().includes("crm.list.oggetto"));
    expect(th).toBeDefined();
    await th!.trigger("click");
    await flushPromises();
    expect(list).toHaveBeenCalledTimes(1);
    const [, page, , sort] = list.mock.calls[0];
    expect(page).toBe(1);
    expect(sort).toEqual({ key: "oggetto", dir: "asc" });
  });
});
