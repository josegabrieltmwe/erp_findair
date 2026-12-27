import { describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { createI18n } from "vue-i18n";
import { createVuetify } from "vuetify";
import * as components from "vuetify/components";
import HomePage from "@shared/dashboard/HomePage.vue";
import { useCockpitStore } from "@shared/dashboard/cockpit.store";
import es from "@/locales/es.json";
import home from "@/modules/home/locales/es.json";

vi.mock("vue-router", () => ({ useRouter: () => ({ hasRoute: () => true, push: vi.fn() }) }));

const i18n = createI18n({ legacy: false, locale: "es", messages: { es: { ...es, ...home } as never } });

async function render(errors: Record<string, string>) {
  const pinia = createPinia();
  setActivePinia(pinia);
  const cockpit = useCockpitStore();
  cockpit.ensureCategories = vi.fn();
  cockpit.errors = errors;
  const wrapper = mount(HomePage, {
    props: { categories: ["courier_ops_in"], hideZero: true },
    global: { plugins: [pinia, i18n, createVuetify({ components })] },
  });
  await flushPromises();
  return wrapper;
}

const allClear = (es as never as Record<string, any>).home?.cockpit?.all_zero ?? (home as any).home.cockpit.all_zero;

describe("HomePage: «todo al día»", () => {
  it("lo dice cuando las fuentes respondieron y todo está en cero", async () => {
    const w = await render({});
    expect(w.text()).toContain(allClear);
  });

  it("no lo dice si una fuente falló: enseña el error y el total queda sin dato", async () => {
    const w = await render({ courier_ops_in: "Failed to fetch" });
    expect(w.text()).not.toContain(allClear);
    expect(w.text()).toContain("Failed to fetch");
    const totals = w.findAll('[data-testid="home-section-total"]').map((el) => el.text());
    expect(totals.length).toBeGreaterThan(0);
    expect(totals).toContain("—");
  });
});
