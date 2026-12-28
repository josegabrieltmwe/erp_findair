import { describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import { createI18n } from "vue-i18n";
import { createVuetify } from "vuetify";
import * as components from "vuetify/components";
import * as directives from "vuetify/directives";
import ListingQueueSelector from "./ListingQueueSelector.vue";
import type { QueueGroup } from "./queueCatalog";

/**
 * Selector de colas: botón con el nombre de la cola activa y su cifra; el panel (columnas por grupo, cifra por cola,
 * «Todas» al final) se abre con un clic y elegir una cola emite su `type`.
 */
const groups: QueueGroup[] = [
  {
    section: "operations_in",
    items: [
      { key: "dacontr", countKey: "dacontr", icon: "mdi-check", label: "Por controlar" },
      { key: "badaddr", countKey: "badaddr", icon: "mdi-map", label: "Direcciones erróneas" },
    ],
  },
  {
    section: "operations_out",
    items: [{ key: "in_transit", countKey: "intransit", icon: "mdi-truck", label: "En tránsito" }],
  },
];

const i18n = createI18n({
  legacy: false,
  locale: "es",
  messages: {
    es: {
      listing: {
        queue: { change: "Cambiar de cola", group_all: "Todo", label: "Colas", groups: { operations_in: "IN", operations_out: "OUT" }, desc: { dacontr: "Tus expediciones sin controlar" } },
      },
    },
  },
});

function make(props: Record<string, unknown> = {}) {
  return mount(ListingQueueSelector, {
    props: { groups, modelValue: "dacontr", allKey: "all", allLabel: "Todas", labelKeyPrefix: "x.tile", descKeyPrefix: "listing.queue.desc", ...props },
    global: { plugins: [i18n, createVuetify({ components, directives })] },
    attachTo: document.body,
  });
}

describe("ListingQueueSelector", () => {
  it("muestra el nombre de la cola activa y su cifra viva", () => {
    const w = make({ counts: { dacontr: 9 }, activeCount: 5 });
    expect(w.get('[data-testid="queue-selector"]').text()).toContain("Por controlar");
    expect(w.get('[data-testid="queue-selector-count"]').text()).toBe("5");
    w.unmount();
  });

  it("sin dato no pinta píldora", () => {
    const w = make();
    expect(w.find('[data-testid="queue-selector-count"]').exists()).toBe(false);
    w.unmount();
  });

  it("el panel lista las colas con su cifra (por countKey), «Todas» al final, y elegir emite el type", async () => {
    const w = make({ counts: { dacontr: 5, badaddr: 2, intransit: 1200 } });
    await w.get('[data-testid="queue-selector"]').trigger("click");
    const panel = document.body.querySelector(".lqs__panel") as HTMLElement;
    expect(panel).not.toBeNull();
    const names = [...panel.querySelectorAll(".lqs__item-name")].map((e) => e.textContent);
    expect(names).toEqual(["Por controlar", "Direcciones erróneas", "En tránsito", "Todas"]);
    const transit = panel.querySelector('[data-testid="queue-in_transit"]') as HTMLElement;
    expect(transit.textContent).toContain("1");
    expect(transit.querySelector(".lqs__item-count")?.textContent).toMatch(/1\D?200/);
    (panel.querySelector('[data-testid="queue-badaddr"]') as HTMLElement).click();
    expect(w.emitted("select")?.[0]).toEqual(["badaddr"]);
    w.unmount();
  });

  it("el tooltip usa la explicación traducida y, sin ella, el nombre de la cola", async () => {
    const w = make();
    await w.get('[data-testid="queue-selector"]').trigger("click");
    const panel = document.body.querySelector(".lqs__panel") as HTMLElement;
    expect(panel.querySelector('[data-testid="queue-dacontr"]')?.getAttribute("title")).toBe("Tus expediciones sin controlar");
    expect(panel.querySelector('[data-testid="queue-badaddr"]')?.getAttribute("title")).toBe("Direcciones erróneas");
    w.unmount();
  });

  it("sin cola activa muestra «Todas»", () => {
    const w = make({ modelValue: "all" });
    expect(w.get('[data-testid="queue-selector"]').text()).toContain("Todas");
    w.unmount();
  });
});
