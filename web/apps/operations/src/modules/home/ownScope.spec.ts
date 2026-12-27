import { afterEach, describe, expect, it } from "vitest";
import { ownScopeQuery } from "@shared/dashboard/ownScope";
import {
  buildShipmentListQuery,
  parseShipmentListQuery,
} from "@/modules/shipment/stores/shipment_list.store";
import {
  buildCargoListQuery,
  parseCargoListQuery,
} from "@/modules/cargo/stores/cargo_list.store";

const asTmwe = () => {
  (globalThis as unknown as { window: unknown }).window = {
    __TMWE_OPERATIONS__: { isTmwe: true },
    location: { search: "", pathname: "/" },
  };
};
afterEach(() => {
  delete (globalThis as unknown as { window?: unknown }).window;
});

describe("las tarjetas de Inicio abren la lista con el ámbito que contaron", () => {
  it("el personal TMWE llega con scope=own y la lista no pide toda la red", () => {
    asTmwe();
    const query = ownScopeQuery("shipment-list", { type: "badaddr" });
    expect(query).toEqual({ type: "badaddr", scope: "own" });
    expect(buildShipmentListQuery(parseShipmentListQuery(query)).view_mode).toBe("b2b");
    expect(buildCargoListQuery(parseCargoListQuery({ scope: "own" })).view_mode).toBe("b2b");
  });

  it("sin el filtro (menú o al quitarlo) TMWE sigue viendo toda la red", () => {
    asTmwe();
    expect(buildShipmentListQuery(parseShipmentListQuery({})).view_mode).toBe("erp");
    expect(buildCargoListQuery(parseCargoListQuery({})).view_mode).toBe("erp");
  });

  it("no se añade a otras pantallas ni a quien no ve toda la red", () => {
    asTmwe();
    expect(ownScopeQuery("giacenze", {})).toEqual({});
    delete (globalThis as unknown as { window?: unknown }).window;
    expect(ownScopeQuery("shipment-list", {})).toEqual({});
  });
});
