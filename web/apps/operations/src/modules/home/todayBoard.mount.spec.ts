import { describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { createI18n } from "vue-i18n";
import { createVuetify } from "vuetify";
import * as components from "vuetify/components";
import TodayBoard from "@shared/dashboard/TodayBoard.vue";
import { useCockpitStore } from "@shared/dashboard/cockpit.store";
import { useTodayStore } from "@shared/dashboard/today.store";
import es from "@/locales/es.json";
import home from "@/modules/home/locales/es.json";

vi.mock("vue-router", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@shared/composables/useAccess", async () => {
  const { ref } = await import("vue");
  return {
    useAccess: () => ({
      access: ref({ scopes: [], known: false }),
      ensureProfile: () => Promise.resolve(),
    }),
  };
});

const i18n = createI18n({ legacy: false, locale: "es", messages: { es: { ...es, ...home } as never } });

describe("Hoy: cada tarjeta por su cuenta", () => {
  it("una fuente que falla no tapa a las demás y se reintenta sola", async () => {
    const pinia = createPinia();
    setActivePinia(pinia);
    const cockpit = useCockpitStore();
    cockpit.ensureCategories = vi.fn();
    cockpit.forceRefresh = vi.fn();
    useTodayStore().loadSpecial = vi.fn(() => Promise.resolve());
    cockpit.counts = { badaddr: 14 };
    cockpit.errors = { cargo_lifecycle: "Failed to fetch" };

    const w = mount(TodayBoard, { global: { plugins: [pinia, i18n, createVuetify({ components })] } });
    await flushPromises();

    expect(w.find('[data-testid="home-today-badaddr"]').text()).toContain("14");
    expect(w.find('[data-testid="home-today-toqt"]').text()).toContain("n/d");
    await w.find('[data-testid="home-today-retry-toqt"]').trigger("click");
    expect(cockpit.forceRefresh).toHaveBeenCalledWith(["cargo_lifecycle"], "/bff/v1");
  });
});
