import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";

const update = vi.fn();
vi.mock("@shipment/services/shipment.service", () => ({
  shipmentService: { update: (...a: unknown[]) => update(...a) },
}));
vi.mock("@shipment/services/http", () => ({ http: {} }));
vi.mock("@shipment/plugins/i18n", () => ({ i18n: { global: { t: (k: string) => k, locale: { value: "es" } } } }));

import { useShipmentStore } from "./shipment.store";
import { useToastStore } from "./toast.store";

describe("shipment.store update: campos ignorados por el servidor", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    update.mockReset();
    vi.stubGlobal("window", { setTimeout: () => 0 });
  });

  function setup() {
    const store = useShipmentStore();
    store.shipment = { id: 7, km_forza: "1", note: "a" } as never;
    return { store, toasts: useToastStore() };
  }

  it("avisa y no muestra «Saved» si el servidor ignora el campo", async () => {
    update.mockResolvedValue({
      success: true,
      data: { updated: 0, id: 7, ignored_fields: ["km_forza"] },
    });
    const { store, toasts } = setup();
    const ok = await store.update({ km_forza: "9" } as never);
    expect(ok).toBe(false);
    const kinds = toasts.items.map((t) => t.kind);
    expect(kinds).toContain("warning");
    expect(kinds).not.toContain("success");
    expect((store.shipment as never as { km_forza: string }).km_forza).toBe("1");
  });

  it("guardado completo sigue mostrando «Saved»", async () => {
    update.mockResolvedValue({ success: true, data: { updated: 1, id: 7 } });
    const { store, toasts } = setup();
    expect(await store.update({ note: "b" } as never)).toBe(true);
    expect(toasts.items.map((t) => t.kind)).toEqual(["success"]);
  });

  it("AWB manual: avisa de la fecha de envío al courier fijada por el servidor y la refleja", async () => {
    update.mockResolvedValue({
      success: true,
      data: {
        updated: true,
        id: 7,
        side_effects: { awb_courier_date: { data_corriere: "2026-12-09", AWB_id_forn: 3 } },
      },
    });
    const { store, toasts } = setup();
    expect(await store.update({ AWB_forn: "9078408640" } as never)).toBe(true);
    const kinds = toasts.items.map((t) => t.kind);
    expect(kinds).toContain("info");
    expect(kinds).toContain("success");
    expect((store.shipment as never as { data_corriere: string }).data_corriere).toBe("2026-12-09");
  });

  it("sin efecto de fecha de courier no se muestra el aviso", async () => {
    update.mockResolvedValue({ success: true, data: { updated: true, id: 7, side_effects: {} } });
    const { store, toasts } = setup();
    await store.update({ note: "c" } as never);
    expect(toasts.items.map((t) => t.kind)).toEqual(["success"]);
  });
});
