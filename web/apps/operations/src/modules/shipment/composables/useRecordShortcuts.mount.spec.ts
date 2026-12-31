import { describe, it, expect, vi, afterEach } from "vitest";
import { mount } from "@vue/test-utils";
import { defineComponent, h } from "vue";
import { useRecordShortcuts } from "@shared/detail/useRecordShortcuts";

function setup(total = 3) {
  const nav = {
    hasPrev: { value: true },
    hasNext: { value: true },
    total: { value: total },
    records: { value: [{ id: 1 }, { id: 2 }, { id: 3 }] },
    goPrev: vi.fn(),
    goNext: vi.fn(),
    goTo: vi.fn(),
  };
  const back = vi.fn();
  const w = mount(
    defineComponent({
      setup() {
        useRecordShortcuts(nav, back);
        return () => h("div");
      },
    }),
  );
  return { nav, back, w };
}
const press = (key: string) =>
  document.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));

describe("useRecordShortcuts", () => {
  afterEach(() => (document.body.innerHTML = ""));

  it("j/k y flechas recorren el grupo; Esc vuelve", () => {
    const { nav, back, w } = setup();
    press("j");
    press("ArrowLeft");
    press("Escape");
    expect(nav.goNext).toHaveBeenCalledTimes(1);
    expect(nav.goPrev).toHaveBeenCalledTimes(1);
    expect(back).toHaveBeenCalledTimes(1);
    w.unmount();
  });

  it("g g va al primero y G al último", () => {
    const { nav, w } = setup();
    press("g");
    press("g");
    press("G");
    expect(nav.goTo).toHaveBeenNthCalledWith(1, 1);
    expect(nav.goTo).toHaveBeenNthCalledWith(2, 3);
    w.unmount();
  });

  it("sin grupo no navega, y con una ventana abierta Esc no vuelve", () => {
    const { nav, back, w } = setup(0);
    press("j");
    expect(nav.goNext).not.toHaveBeenCalled();
    const o = document.createElement("div");
    o.className = "v-overlay--active";
    document.body.appendChild(o);
    press("Escape");
    expect(back).not.toHaveBeenCalled();
    w.unmount();
  });

  it("no actúa con el foco en un campo", () => {
    const { nav, w } = setup();
    const i = document.createElement("input");
    document.body.appendChild(i);
    i.dispatchEvent(new KeyboardEvent("keydown", { key: "j", bubbles: true }));
    expect(nav.goNext).not.toHaveBeenCalled();
    w.unmount();
  });
});
