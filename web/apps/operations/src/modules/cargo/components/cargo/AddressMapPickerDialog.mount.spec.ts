import { beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { defineComponent, h, onMounted } from "vue";
import { createI18n } from "vue-i18n";
import { createVuetify } from "vuetify";
import * as components from "vuetify/components";
import * as directives from "vuetify/directives";

const key = vi.hoisted(() => ({ value: "KEY" }));
const places = vi.hoisted(() => ({
  autocomplete: vi.fn(),
  detail: vi.fn(),
  reverse: vi.fn(),
}));
const clickHandlers = vi.hoisted(() => ({
  click: null as null | ((e: unknown) => void),
}));

vi.mock("@cargo/services/mapsKey.service", () => ({
  mapsKeyService: { get: async () => key.value },
}));
vi.mock("@cargo/services/places.service", () => ({ placesService: places }));
vi.mock("@shared/maps/googleMapsLoader", () => ({
  mapsAuthFailed: () => false,
  loadGoogleMaps: async () => ({
    importLibrary: async () => ({
      Map: function (this: Record<string, unknown>) {
        this.addListener = (name: string, cb: (e: unknown) => void) => {
          if (name === "click") clickHandlers.click = cb;
        };
        this.panTo = vi.fn();
        this.setZoom = vi.fn();
        this.getZoom = () => 15;
      },
      Circle: function (this: Record<string, unknown>) {
        this.setMap = vi.fn();
        this.setCenter = vi.fn();
        this.setRadius = vi.fn();
      },
    }),
  }),
}));

import AddressMapPickerDialog from "./AddressMapPickerDialog.vue";

/** v-dialog en línea que dispara `after-enter` al montarse (como al terminar la transición). */
const DialogStub = defineComponent({
  props: { modelValue: Boolean },
  emits: ["after-enter"],
  setup(props, { slots, emit }) {
    onMounted(() => emit("after-enter"));
    return () =>
      props.modelValue ? h("div", { class: "stub-dialog" }, slots.default?.()) : null;
  },
});

function mountDialog() {
  const i18n = createI18n({
    legacy: false,
    locale: "en",
    missingWarn: false,
    fallbackWarn: false,
    messages: { en: {} },
  });
  return mount(AddressMapPickerDialog, {
    props: { modelValue: true, country: "IT" },
    global: {
      plugins: [createVuetify({ components, directives }), i18n],
      stubs: { VDialog: DialogStub },
    },
  });
}

const DETAIL = { address: "Via Roma 1", cap: "20100", city: false, prov: false, country: [] };

beforeEach(() => {
  key.value = "KEY";
  clickHandlers.click = null;
  Object.values(places).forEach((f) => f.mockReset());
});

describe("AddressMapPickerDialog", () => {
  it("sin clave de Google Maps lo explica y no crea el mapa", async () => {
    key.value = "";
    const wrapper = mountDialog();
    await flushPromises();
    expect(wrapper.find(".address-map-error").text()).toBe("cargo.addr.map_no_key");
    expect(clickHandlers.click).toBeNull();
  });

  it("un punto del mapa sin lugar se confirma con geocodificación inversa", async () => {
    places.reverse.mockResolvedValue(DETAIL);
    const wrapper = mountDialog();
    await vi.waitFor(() => expect(clickHandlers.click).not.toBeNull());
    expect(wrapper.find(".address-map-confirm").exists()).toBe(false);
    clickHandlers.click!({ latLng: { lat: () => 45.1, lng: () => 9.2 } });
    await flushPromises();
    await wrapper.find(".address-map-confirm").trigger("click");
    await flushPromises();
    expect(places.reverse).toHaveBeenCalledWith(45.1, 9.2);
    expect(places.detail).not.toHaveBeenCalled();
    const emitted = wrapper.emitted("select")!;
    expect(emitted).toHaveLength(1);
    expect(emitted[0][0]).toMatchObject({
      address: "Via Roma 1",
      location: { lat: 45.1, lng: 9.2 },
    });
    expect(wrapper.emitted("update:modelValue")!.at(-1)).toEqual([false]);
  });

  it("un lugar de Google (placeId) se resuelve con su detalle", async () => {
    places.detail.mockResolvedValue(DETAIL);
    const wrapper = mountDialog();
    await vi.waitFor(() => expect(clickHandlers.click).not.toBeNull());
    const stop = vi.fn();
    clickHandlers.click!({ placeId: "PID", stop, latLng: { lat: () => 1, lng: () => 2 } });
    await flushPromises();
    expect(stop).toHaveBeenCalled();
    await wrapper.find(".address-map-confirm").trigger("click");
    await flushPromises();
    expect(places.detail).toHaveBeenCalledWith("PID");
    expect(places.reverse).not.toHaveBeenCalled();
    expect(wrapper.emitted("select")).toHaveLength(1);
  });

  it("sin dirección en ese punto avisa y mantiene el mapa abierto", async () => {
    places.reverse.mockResolvedValue(null);
    const wrapper = mountDialog();
    await vi.waitFor(() => expect(clickHandlers.click).not.toBeNull());
    clickHandlers.click!({ latLng: { lat: () => 0, lng: () => 0 } });
    await flushPromises();
    await wrapper.find(".address-map-confirm").trigger("click");
    await flushPromises();
    expect(wrapper.find(".address-map-notice").text()).toBe("cargo.addr.map_reverse_error");
    expect(wrapper.emitted("select")).toBeUndefined();
    expect(wrapper.emitted("update:modelValue")).toBeUndefined();
  });

  it("GPS: coloca el pin con la precisión y confirma con reverse", async () => {
    places.reverse.mockResolvedValue(DETAIL);
    Object.defineProperty(navigator, "geolocation", {
      configurable: true,
      value: {
        getCurrentPosition: (ok: (p: unknown) => void) =>
          ok({ coords: { latitude: 45.5, longitude: 9.3, accuracy: 42.4 } }),
      },
    });
    const wrapper = mountDialog();
    await vi.waitFor(() => expect(clickHandlers.click).not.toBeNull());
    await wrapper.find('[aria-label="cargo.addr.map_use_my_location"]').trigger("click");
    await flushPromises();
    expect(wrapper.find(".address-map-hint").text()).toBe("cargo.addr.map_accuracy");
    await wrapper.find(".address-map-confirm").trigger("click");
    await flushPromises();
    expect(places.reverse).toHaveBeenCalledWith(45.5, 9.3);
    delete (navigator as unknown as Record<string, unknown>).geolocation;
  });
});
