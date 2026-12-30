import { describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import { createI18n } from "vue-i18n";
import { createVuetify } from "vuetify";
import * as components from "vuetify/components";
import * as directives from "vuetify/directives";
import ListingDataView from "./ListingDataView.vue";

/** En scroll infinito las filas se pueden marcar, igual que en paginado. */
const i18n = createI18n({ legacy: false, locale: "es", missingWarn: false, fallbackWarn: false, messages: { es: {} } });
const rows = [{ id: 1 }, { id: 2 }];

function make(props: Record<string, unknown> = {}) {
  globalThis.IntersectionObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof IntersectionObserver;
  return mount(ListingDataView, {
    props: {
      source: { rows, total: 2, loading: false, page: 1, perPage: 25, sort: "id", sortDir: "DESC", loadMore: async () => {} },
      headers: [{ key: "id", title: "ID" }],
      selected: [],
      mode: "infinite",
      sortKeyMap: {},
      ...props,
    } as never,
    global: { plugins: [createVuetify({ components, directives }), i18n] },
  });
}

describe("ListingDataView: selección en scroll infinito", () => {
  it("marcar una fila emite la selección y no abre el registro", async () => {
    const w = make();
    await w.findAll("tbody input[type=checkbox]")[1].setValue(true);
    expect(w.emitted("update:selected")?.[0]).toEqual([[{ id: 2 }]]);
    expect(w.emitted("row-click")).toBeUndefined();
  });

  it("la casilla de cabecera marca las filas cargadas y, ya marcadas, las desmarca", async () => {
    const w = make();
    await w.find("thead input[type=checkbox]").setValue(true);
    expect(w.emitted("update:selected")?.[0]).toEqual([rows]);
    await w.setProps({ selected: rows } as never);
    await w.find("thead input[type=checkbox]").setValue(false);
    expect(w.emitted("update:selected")?.[1]).toEqual([[]]);
  });

  it("respeta itemSelectable y selectable=false", async () => {
    const w = make({ itemSelectable: (r: { id: number }) => r.id !== 1 });
    await w.find("thead input[type=checkbox]").setValue(true);
    expect(w.emitted("update:selected")?.[0]).toEqual([[{ id: 2 }]]);
    expect(make({ selectable: false }).find("input[type=checkbox]").exists()).toBe(false);
  });
});
