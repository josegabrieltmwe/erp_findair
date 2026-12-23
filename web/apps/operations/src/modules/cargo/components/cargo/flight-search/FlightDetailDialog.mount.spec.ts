import { describe, expect, it, vi } from "vitest";
import { shallowMount } from "@vue/test-utils";
import { defineComponent, h } from "vue";
import FlightDetailDialog from "./FlightDetailDialog.vue";
import {
  normalizeRate,
  type FlightRate,
} from "@cargo/services/flight_search.service";

vi.mock("vue-i18n", () => ({
  useI18n: () => ({ t: (k: string) => k, locale: { value: "es" } }),
}));

const rate = normalizeRate({
  short_id: "wc_x",
  airline_code: "IB",
  source: "published",
  client_price: { total: 1871.05 },
  cost: { total: 1627 },
  currency: "EUR",
  pricing: {
    excluded_surcharges: [
      { code: "POD", name: "Proof of delivery", amount_supplier: 25 },
    ],
  },
} as unknown as FlightRate);

/** Sustituye AppDialog para renderizar su contenido. */
const Dialog = defineComponent({
  setup:
    (_, { slots }) =>
    () =>
      h("div", slots.default?.()),
});

const render = (canSeeCosts: boolean) =>
  shallowMount(FlightDetailDialog, {
    props: { modelValue: true, rate, canSeeCosts, saving: false },
    global: {
      renderStubDefaultSlot: true,
      stubs: {
        AppDialog: Dialog,
        "v-table": { template: "<table><slot /></table>" },
      },
    },
  });

describe("FlightDetailDialog: extras no cobrados", () => {
  it("se muestran a quien puede ver costes", () => {
    const w = render(true);
    expect(w.text()).toContain("cargo.flight.extras_title");
    expect(w.text()).toContain("Proof of delivery");
  });

  it("no se muestran sin permiso de costes", () => {
    expect(render(false).text()).not.toContain("cargo.flight.extras_title");
  });
});
