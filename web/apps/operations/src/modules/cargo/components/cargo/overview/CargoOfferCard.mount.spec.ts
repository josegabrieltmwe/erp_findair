import { describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { createI18n } from "vue-i18n";
import { createVuetify } from "vuetify";
import * as components from "vuetify/components";
import es from "@/locales/es.json";
import cargoEs from "@/modules/cargo/locales/es.json";
import { useCargoStore } from "@cargo/stores/cargo.store";
import { clientOfferService } from "@cargo/services/client_offer.service";
import CargoOfferCard from "./CargoOfferCard.vue";

const i18n = createI18n({
  legacy: false,
  locale: "es",
  messages: { es: { ...es, ...cargoEs } as never },
});

function render(cargo: Record<string, unknown>) {
  const pinia = createPinia();
  setActivePinia(pinia);
  const store = useCargoStore();
  store.cargo = { id: 5025135, ...cargo } as never;
  store.load = vi.fn();
  const wrapper = mount(CargoOfferCard, {
    attachTo: document.body,
    global: { plugins: [pinia, i18n, createVuetify({ components })] },
  });
  return { wrapper, store };
}

const staff = {
  costo_volo_previsto: 100.85,
  carico_volo: 151.28,
  offerta: "N",
  gestione: "N",
};

describe("CargoOfferCard", () => {
  it("un cliente (sin coste en la respuesta) no la ve", () => {
    const { wrapper } = render({ offerta: "N", carico_volo: 151.28 });
    expect(wrapper.find('[data-testid="cargo-offer-card"]').exists()).toBe(
      false,
    );
  });

  it("enseña estado y precio, y acepta solo tras confirmar", async () => {
    const setStatus = vi
      .spyOn(clientOfferService, "setStatus")
      .mockResolvedValue({ success: true } as never);
    const { wrapper, store } = render(staff);
    expect(wrapper.find('[data-testid="cargo-offer-state"]').text()).toBe(
      "Por cotizar",
    );
    expect(wrapper.find('[data-testid="cargo-offer-price"]').text()).toContain(
      "151",
    );

    await wrapper.find('[data-testid="cargo-offer-accept"]').trigger("click");
    expect(setStatus).not.toHaveBeenCalled();
    document
      .querySelector<HTMLElement>('[data-testid="cargo-offer-confirm"]')!
      .click();
    await flushPromises();
    expect(setStatus).toHaveBeenCalledWith(5025135, "A");
    expect(store.load).toHaveBeenCalledWith(5025135);
    wrapper.unmount();
  });
});
