import { describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { reactive } from "vue";
import { createI18n } from "vue-i18n";
import { createVuetify } from "vuetify";
import * as components from "vuetify/components";
import es from "@/locales/es.json";
import FichaNotesRows from "@shared/detail/FichaNotesRows.vue";

const i18n = createI18n({
  legacy: false,
  locale: "es",
  messages: { es: es as never },
});

function render(local: string, readonly = false) {
  const commit = vi.fn().mockResolvedValue(undefined);
  const binding = reactive({ local, commit });
  const wrapper = mount(FichaNotesRows, {
    attachTo: document.body,
    props: { notes: [{ key: "a", label: "Operativa", binding }], readonly },
    global: { plugins: [i18n, createVuetify({ components })] },
  });
  return { wrapper, binding, commit };
}

describe("FichaNotesRows", () => {
  it("muestra la nota y, vacía, «Añadir nota»", () => {
    expect(render("Llamar antes").wrapper.text()).toContain("Llamar antes");
    expect(render("").wrapper.text()).toContain("Añadir nota");
  });

  it("edita en el cuadro y guarda solo al pulsar Guardar", async () => {
    const { wrapper, binding, commit } = render("vieja");
    await wrapper.find('[data-testid="note-row-a"]').trigger("click");
    const ta = document.querySelector<HTMLTextAreaElement>(
      '[data-testid="note-dialog-text"] textarea',
    )!;
    ta.value = "nueva";
    ta.dispatchEvent(new Event("input"));
    await flushPromises();
    expect(commit).not.toHaveBeenCalled();
    document
      .querySelector<HTMLElement>('[data-testid="note-dialog-save"]')!
      .click();
    await flushPromises();
    expect(binding.local).toBe("nueva");
    expect(commit).toHaveBeenCalledTimes(1);
    wrapper.unmount();
  });

  it("sin permiso no hay lápiz ni botón Guardar", async () => {
    const { wrapper } = render("texto", true);
    expect(wrapper.find(".nrow-icon").exists()).toBe(false);
    await wrapper.find('[data-testid="note-row-a"]').trigger("click");
    expect(
      document.querySelector('[data-testid="note-dialog-save"]'),
    ).toBeNull();
    wrapper.unmount();
  });
});
