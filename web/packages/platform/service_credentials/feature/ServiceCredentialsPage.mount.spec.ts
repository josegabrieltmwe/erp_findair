import { describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import { defineComponent, h, nextTick } from "vue";
import { createI18n } from "vue-i18n";

import ServiceCredentialsPage from "./ServiceCredentialsPage.vue";

/**
 * Pantalla de Ajustes de credenciales de servicios: sin partner seleccionado trabaja con las credenciales
 * de la casa (id 0); al elegir un partner, el componente se vuelve a montar con su id.
 */

const i18n = createI18n({
  legacy: false,
  locale: "es",
  missingWarn: false,
  fallbackWarn: false,
  messages: { es: {} },
});

const TabStub = defineComponent({
  name: "ServiceCredentialsPartnerTab",
  props: { idAnagrafica: { type: Number, required: true } },
  setup(props) {
    return () => h("div", { class: "tab-stub", "data-id": String(props.idAnagrafica) });
  },
});
const AutocompleteStub = defineComponent({
  name: "CmAnagraficaAutocomplete",
  props: { modelValue: { type: Number, default: null } },
  emits: ["update:modelValue"],
  setup(_, { emit }) {
    return () =>
      h("button", { class: "pick", onClick: () => emit("update:modelValue", 77) }, "pick");
  },
});

function mountPage() {
  return mount(ServiceCredentialsPage, {
    global: {
      plugins: [i18n],
      stubs: {
        CmSectionHeader: true,
        ServiceCredentialsPartnerTab: TabStub,
        CmAnagraficaAutocomplete: AutocompleteStub,
        "v-card": { template: "<div><slot /></div>" },
      },
    },
  });
}

describe("ServiceCredentialsPage", () => {
  it("sin partner muestra las credenciales de la casa (id 0)", () => {
    const wrapper = mountPage();
    expect(wrapper.find(".tab-stub").attributes("data-id")).toBe("0");
  });

  it("al elegir un partner monta la pestaña con su id", async () => {
    const wrapper = mountPage();
    await wrapper.find(".pick").trigger("click");
    await nextTick();
    expect(wrapper.find(".tab-stub").attributes("data-id")).toBe("77");
  });
});
