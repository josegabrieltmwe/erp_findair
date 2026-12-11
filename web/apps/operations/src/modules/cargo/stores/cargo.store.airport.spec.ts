import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";

const cargoSvc = vi.hoisted(() => ({ load: vi.fn(), update: vi.fn() }));
const addrSvc = vi.hoisted(() => ({ list: vi.fn() }));
const pkgSvc = vi.hoisted(() => ({ list: vi.fn() }));
// vitest.config.ts no define el alias @cargo: se simulan los módulos que el store importa con él.
vi.mock("@cargo/services/cargo.service", () => ({
  cargoService: cargoSvc,
  cargoAddressesService: addrSvc,
  packagesService: pkgSvc,
}));
vi.mock("@cargo/plugins/i18n", () => ({
  i18n: { global: { t: (k: string) => k } },
}));
vi.mock("@cargo/services/http", () => ({ http: vi.fn() }));
vi.mock("@cargo/services/anagrafica.service", () => ({
  anagraficaService: { getById: vi.fn().mockResolvedValue(null) },
}));
vi.mock("@cargo/composables/useCargoState", () => ({
  useCargoState: () => ({ readonly: () => false }),
}));
vi.mock("@cargo/validation/cargoRules", () => ({
  validateDraft: vi.fn(() => ({})),
}));
vi.mock("./toast.store", () => ({
  useToastStore: () => ({ push: vi.fn() }),
}));
vi.mock("@tmwe/shared-frontend/composables/useEntityCreate", () => ({
  useEntityCreate: () => ({ creating: { value: false }, create: vi.fn() }),
}));

import { useCargoStore } from "./cargo.store";

const addresses = (cargoId: number, sedeLabel: string, usesSede: boolean) => ({
  success: true,
  data: {
    cargo_id: cargoId,
    destination: null,
    pickup: null,
    agency: null,
    handler: null,
    uses_sede_address: usesSede,
    sede: { label: sedeLabel },
  },
});

describe("cargo.store: aeropuertos y direcciones como una sola entidad", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    Object.values(cargoSvc).forEach((f) => f.mockReset());
    addrSvc.list.mockReset();
    pkgSvc.list.mockReset();
    pkgSvc.list.mockResolvedValue({ success: true, data: { packages: [] } });
  });

  it("load() rellena la sede y usesSedeAddress", async () => {
    cargoSvc.load.mockResolvedValue({ success: true, data: { id: 1 } });
    addrSvc.list.mockResolvedValue(addresses(1, "MAXIMUS MILAN", true));
    const store = useCargoStore();
    await store.load(1);
    expect(store.sede).toEqual({ label: "MAXIMUS MILAN" });
    expect(store.usesSedeAddress).toBe(true);
  });

  it("load() de otro cargo no arrastra la sede del anterior", async () => {
    cargoSvc.load.mockResolvedValue({ success: true, data: { id: 1 } });
    addrSvc.list.mockResolvedValue(addresses(1, "MAXIMUS MILAN", true));
    const store = useCargoStore();
    await store.load(1);
    cargoSvc.load.mockResolvedValue({ success: true, data: { id: 2 } });
    addrSvc.list.mockResolvedValue({ success: false });
    await store.load(2);
    expect(store.sede).toBeNull();
    expect(store.usesSedeAddress).toBe(false);
  });

  it("guardar un aeropuerto trae id_partner derivado y relee direcciones, sin pisar otros campos", async () => {
    cargoSvc.load.mockResolvedValue({ success: true, data: { id: 5 } });
    addrSvc.list.mockResolvedValue(addresses(5, "S", false));
    const store = useCargoStore();
    await store.load(5);

    cargoSvc.update.mockResolvedValue({
      success: true,
      data: { updated: true, header_updated: true, side_effects: {} },
    });
    // El servidor devuelve id_partner nuevo y un `note` distinto al que el operador está escribiendo ahora.
    cargoSvc.load.mockResolvedValue({
      success: true,
      data: { id: 5, id_partner: "77", note: "valor viejo del servidor" },
    });
    store.cargo = {
      id: 5,
      id_partner: "0",
      note: "escribiendo…",
    } as unknown as typeof store.cargo;
    addrSvc.list.mockClear();

    expect(await store.update({ terminal_part: "MXP" } as never)).toBe(true);
    await vi.waitFor(() => expect(addrSvc.list).toHaveBeenCalledTimes(1));
    await vi.waitFor(() =>
      expect(
        (store.cargo as unknown as Record<string, unknown>).id_partner,
      ).toBe("77"),
    );

    const row = store.cargo as unknown as Record<string, unknown>;
    expect(row.terminal_part).toBe("MXP");
    expect(row.note).toBe("escribiendo…");
  });

  it("un campo que no es aeropuerto no dispara relecturas", async () => {
    cargoSvc.load.mockResolvedValue({ success: true, data: { id: 5 } });
    addrSvc.list.mockResolvedValue(addresses(5, "S", false));
    const store = useCargoStore();
    await store.load(5);
    cargoSvc.update.mockResolvedValue({
      success: true,
      data: { header_updated: true },
    });
    cargoSvc.load.mockClear();
    addrSvc.list.mockClear();
    await store.update({ note: "x" } as never);
    expect(cargoSvc.load).not.toHaveBeenCalled();
    expect(addrSvc.list).not.toHaveBeenCalled();
  });
});
