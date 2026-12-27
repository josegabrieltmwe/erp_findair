import { describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { createI18n } from "vue-i18n";
import { createVuetify } from "vuetify";
import * as components from "vuetify/components";
import UserMenu from "@shared/platform/UserMenu.vue";
import { themeMode } from "@shared/platform/themeMode";
import es from "@/locales/es.json";

vi.mock("@shared/composables/useProfile", async () => {
  const { ref } = await import("vue");
  return { useProfile: () => ({ profile: ref(null), ensureProfile: () => Promise.resolve() }) };
});
vi.mock("@shared/anagrafiche/stores/toast.store", () => ({ useToastStore: () => ({ error: vi.fn() }) }));

const i18n = createI18n({ legacy: false, locale: "es", messages: { es: es as never, en: {} as never } });

describe("menú del usuario", () => {
  it("lleva el tema oscuro y el idioma, y sigue abierto al usarlos", async () => {
    const w = mount(UserMenu, { global: { plugins: [i18n, createVuetify({ components })] } });
    await w.find('[data-testid="user-menu-trigger"]').trigger("click");

    const before = themeMode.value;
    await w.find('[data-testid="theme-row"]').trigger("click");
    expect(themeMode.value).not.toBe(before);
    expect(w.find('[data-testid="theme-row"]').attributes("aria-checked")).toBe("true");

    await w.find('[data-testid="language-trigger"]').trigger("click");
    await flushPromises();
    expect(w.findAll('[role="option"]').map((o) => o.text())).toEqual(["🇬🇧English", "🇪🇸Español"]);
  });
});
