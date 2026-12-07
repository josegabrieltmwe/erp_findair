import { describe, expect, it, vi } from "vitest";
import { mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { createI18n } from "vue-i18n";
import { createVuetify } from "vuetify";
import * as components from "vuetify/components";
import { ref } from "vue";

vi.mock("@shipment/plugins/i18n", () => ({ i18n: { global: { t: (k: string) => k } } }));

import CargoParentChip from "./CargoParentChip.vue";
import { HOST_CARGO_ID } from "./cargoParent";
import { useShipmentStore } from "@shipment/stores/shipment.store";
import en from "@shipment/locales/en.json";

type Placement = "header" | "origin" | "destination";

function mountChip(placement: Placement, shipment: Record<string, unknown>, hostCargoId?: number) {
  const pinia = createPinia();
  setActivePinia(pinia);
  useShipmentStore().shipment = { id: "900", ...shipment } as never;
  const i18n = createI18n({ legacy: false, locale: "en", missingWarn: false, fallbackWarn: false, messages: { en } });
  return mount(CargoParentChip, {
    props: { placement },
    global: {
      plugins: [pinia, i18n, createVuetify({ components })],
      provide: hostCargoId ? { [HOST_CARGO_ID as symbol]: ref(hostCargoId) } : {},
    },
  });
}

describe("CargoParentChip", () => {
  it("en la cabecera dice qué tramo es y abre el cargo en otra pestaña", () => {
    const link = mountChip("header", { id_cargo: "55", cargo_leg_role: "pickup" }).get("a");
    expect(link.text()).toBe("Pickup for cargo #55");
    expect(link.attributes("href")).toContain("/cargo/55");
    expect(link.attributes("target")).toBe("_blank");
  });

  it("va bajo el destino en la recogida y bajo el origen en la entrega y el handler", () => {
    const cases = [["pickup", "destination", "origin"], ["delivery", "origin", "destination"], ["handler", "origin", "destination"]] as const;
    for (const [role, shown, hidden] of cases) {
      const data = { id_cargo: "55", cargo_leg_role: role };
      expect(mountChip(shown, data).find("a").text()).toBe("Cargo #55");
      expect(mountChip(hidden, data).find("a").exists()).toBe(false);
    }
  });

  it("sin rol solo enlaza en la cabecera, sin inventar el tramo", () => {
    const data = { id_cargo: "55", cargo_leg_role: null };
    expect(mountChip("header", data).text()).toBe("Cargo #55");
    expect(mountChip("origin", data).find("a").exists()).toBe(false);
    expect(mountChip("destination", data).find("a").exists()).toBe(false);
  });

  it("no aparece sin cargo ni dentro de la ficha de ese mismo cargo", () => {
    expect(mountChip("header", { id_cargo: "0" }).find("a").exists()).toBe(false);
    expect(mountChip("header", { id_cargo: "55", cargo_leg_role: "pickup" }, 55).find("a").exists()).toBe(false);
    expect(mountChip("header", { id_cargo: "55", cargo_leg_role: "pickup" }, 60).find("a").exists()).toBe(true);
  });
});
