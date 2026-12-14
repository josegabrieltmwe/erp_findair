import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";

const cargoSvc = vi.hoisted(() => ({ load: vi.fn(), update: vi.fn() }));
const addrSvc = vi.hoisted(() => ({ list: vi.fn(), upsert: vi.fn() }));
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
const legSvc = vi.hoisted(() => ({ syncLeg: vi.fn() }));
vi.mock("@cargo/services/terminal_address.service", () => ({
  terminalAddressService: legSvc,
}));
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

  it("guardar un aeropuerto relee las direcciones y no pisa otros campos", async () => {
    cargoSvc.load.mockResolvedValue({ success: true, data: { id: 5 } });
    addrSvc.list.mockResolvedValue(addresses(5, "S", false));
    const store = useCargoStore();
    await store.load(5);

    cargoSvc.update.mockResolvedValue({
      success: true,
      data: { updated: true, header_updated: true, side_effects: {} },
    });
    store.cargo = {
      id: 5,
      id_partner: "55",
      note: "escribiendo…",
    } as unknown as typeof store.cargo;
    addrSvc.list.mockClear();
    cargoSvc.load.mockClear();

    expect(await store.update({ terminal_part: "MXP" } as never)).toBe(true);
    await vi.waitFor(() => expect(addrSvc.list).toHaveBeenCalledTimes(1));

    const row = store.cargo as unknown as Record<string, unknown>;
    expect(row.terminal_part).toBe("MXP");
    expect(row.note).toBe("escribiendo…");
    expect(row.id_partner).toBe("55");
    expect(cargoSvc.load).not.toHaveBeenCalled();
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

  const leg = (role: string, id: number, editable = true) => ({
    role,
    shipment_id: id,
    side: role === "pickup" ? "origin" : "destination",
    terminal: "MXP",
    terminal_exists: true,
    terminal_has_address: true,
    up_to_date: false,
    editable,
    reason: editable ? null : "invoiced",
  });

  it("guardar un aeropuerto guarda los tramos afectados que devuelve el API", async () => {
    cargoSvc.load.mockResolvedValue({ success: true, data: { id: 5 } });
    addrSvc.list.mockResolvedValue(addresses(5, "S", false));
    const store = useCargoStore();
    await store.load(5);
    cargoSvc.update.mockResolvedValue({
      success: true,
      data: {
        header_updated: true,
        side_effects: {
          linked_legs: [leg("pickup", 500), leg("delivery", 600, false)],
        },
      },
    });
    await store.update({ terminal_part: "MXP" } as never);
    expect(store.airportChange?.legs.map((l) => l.shipment_id)).toEqual([
      500, 600,
    ]);
  });

  it("actualizar un tramo lo quita del aviso; al quedar vacío, el aviso se apaga", async () => {
    cargoSvc.load.mockResolvedValue({ success: true, data: { id: 5 } });
    addrSvc.list.mockResolvedValue(addresses(5, "S", false));
    const store = useCargoStore();
    await store.load(5);
    cargoSvc.update.mockResolvedValue({
      success: true,
      data: {
        header_updated: true,
        side_effects: { linked_legs: [leg("pickup", 500)] },
      },
    });
    await store.update({ terminal_part: "MXP" } as never);
    legSvc.syncLeg.mockResolvedValue(undefined);
    expect(await store.syncLegTerminal("pickup")).toBe(true);
    expect(legSvc.syncLeg).toHaveBeenCalledWith(5, "pickup");
    expect(store.airportChange).toBeNull();
  });

  it("si la actualización del tramo falla, el aviso se mantiene", async () => {
    cargoSvc.load.mockResolvedValue({ success: true, data: { id: 5 } });
    addrSvc.list.mockResolvedValue(addresses(5, "S", false));
    const store = useCargoStore();
    await store.load(5);
    cargoSvc.update.mockResolvedValue({
      success: true,
      data: {
        header_updated: true,
        side_effects: { linked_legs: [leg("pickup", 500)] },
      },
    });
    await store.update({ terminal_part: "MXP" } as never);
    legSvc.syncLeg.mockRejectedValue({ errorCode: "LEG_NOT_EDITABLE" });
    expect(await store.syncLegTerminal("pickup")).toBe(false);
    expect(store.airportChange?.legs).toHaveLength(1);
  });

  it("cambiar de cargo descarta el aviso del anterior", async () => {
    cargoSvc.load.mockResolvedValue({ success: true, data: { id: 5 } });
    addrSvc.list.mockResolvedValue(addresses(5, "S", false));
    const store = useCargoStore();
    await store.load(5);
    cargoSvc.update.mockResolvedValue({
      success: true,
      data: {
        header_updated: true,
        side_effects: { linked_legs: [leg("pickup", 500)] },
      },
    });
    await store.update({ terminal_part: "MXP" } as never);
    cargoSvc.load.mockResolvedValue({ success: true, data: { id: 6 } });
    await store.load(6);
    expect(store.airportChange).toBeNull();
  });

  const withPickup = (airport: string) => {
    const res = addresses(5, "S", false);
    return { ...res, data: { ...res.data, pickup: { dhl_airport: airport } } };
  };

  async function loaded(terminal: string, airport: string) {
    cargoSvc.load.mockResolvedValue({
      success: true,
      data: { id: 5, terminal_part: terminal },
    });
    addrSvc.list.mockResolvedValue(withPickup(airport));
    addrSvc.upsert.mockResolvedValue({ success: true });
    cargoSvc.update.mockResolvedValue({
      success: true,
      data: { header_updated: true },
    });
    const store = useCargoStore();
    await store.load(5);
    return store;
  }

  it("el aeropuerto elegido en la dirección pasa al terminal del cargo", async () => {
    const store = await loaded("AUH", "AUH");
    await store.saveAddress("P", { dhl_airport: "mxp" });
    expect(cargoSvc.update).toHaveBeenCalledWith(5, { terminal_part: "MXP" });
  });

  it("guardar la dirección sin cambiar de aeropuerto respeta el terminal puesto a mano", async () => {
    const store = await loaded("BGY", "MXP");
    await store.saveAddress("P", { dhl_airport: "MXP" });
    expect(cargoSvc.update).not.toHaveBeenCalled();
  });

  it("completa el terminal vacío desde la dirección antes de buscar vuelos", async () => {
    const store = await loaded("", "AUH");
    await store.fillMissingTerminals();
    expect(cargoSvc.update).toHaveBeenCalledWith(5, { terminal_part: "AUH" });
  });

  it("el terminal se guarda aunque falle la relectura de direcciones", async () => {
    const store = await loaded("", "");
    addrSvc.list.mockRejectedValue(new Error("504"));
    await store.saveAddress("D", { dhl_airport: "MXP" });
    expect(cargoSvc.update).toHaveBeenCalledWith(5, { terminal_dest: "MXP" });
  });
});
