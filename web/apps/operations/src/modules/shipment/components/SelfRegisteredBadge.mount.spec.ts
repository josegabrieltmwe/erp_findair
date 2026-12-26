import { describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import { createI18n } from "vue-i18n";
import { createVuetify } from "vuetify";
import * as components from "vuetify/components";
import SelfRegisteredBadge from "@shared/listing/SelfRegisteredBadge.vue";
import es from "@/locales/es.json";
import settings from "@/modules/settings/locales/es.json";

const i18n = createI18n({
  legacy: false,
  locale: "es",
  messages: { es: { ...es, ...settings } as never },
});
const render = (mark: unknown) =>
  mount(SelfRegisteredBadge, {
    props: { mark: mark as never },
    global: { plugins: [i18n, createVuetify({ components })] },
  });

describe("SelfRegisteredBadge", () => {
  it("sin marca no pinta nada", () => {
    expect(render(undefined).find('[data-testid="sr-badge"]').exists()).toBe(false);
  });

  it("pinta SR en rojo y sin aviso si la ficha está completa", () => {
    const w = render({ since: "2026-12-26 10:00:00", billing_missing: [] });
    expect(w.text()).toContain("SR");
    expect(w.find(".bg-error").exists()).toBe(true);
    expect(w.find('[data-testid="sr-badge-billing"]').exists()).toBe(false);
  });

  it("avisa de los datos que faltan, traducidos", () => {
    const w = render({ since: "2026-12-26 10:00:00", billing_missing: ["indirizzo", "citta"] });
    expect(w.find('[data-testid="sr-badge-billing"]').attributes("aria-label")).toBe(
      "Faltan datos de facturación: dirección, ciudad",
    );
  });
});
