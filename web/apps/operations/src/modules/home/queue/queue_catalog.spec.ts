import { describe, expect, it } from "vitest";
import { TODAY_TILES } from "@shared/dashboard/today_catalog";
import { HOME_QUEUES, homeQueuesEnabled, queueActions, queueTile, tileQuery } from "./queue_catalog";

describe("colas de «Hoy»", () => {
  it("cada cola es una tarjeta y lleva a la misma pantalla que la trabaja", () => {
    const pages = {
      shipment: "shipment-list", cargo: "cargo-list", pickup: "pickup-list",
      giacenze: "giacenze", crm: "crm-list", payments: "payments",
    };
    for (const [key, def] of Object.entries(HOME_QUEUES)) {
      expect(queueTile(key)?.link.page, key).toBe(pages[def.kind]);
    }
    expect(queueTile("toString")).toBeUndefined();
    expect(queueTile(["dacontr"])).toBeUndefined();
  });

  it("toda acción declarada existe en el listado de ese tipo y ninguna borra", () => {
    for (const tile of TODAY_TILES) {
      const def = HOME_QUEUES[tile.key];
      if (def?.kind !== "shipment") continue;
      expect(queueActions(tile).sort(), tile.key).toEqual([...def.actions].sort());
      expect(queueActions(tile).filter((a) => a.startsWith("delete"))).toEqual([]);
    }
  });

  it("pide la cola con el mismo filtro que la tarjeta", () => {
    expect(tileQuery(queueTile("dacontr")!)).toMatchObject({ type: "dacontr", kpi: "dacontr" });
    expect(tileQuery(queueTile("resi")!)).toMatchObject({ consegna_stato: "5" });
  });

  it("apagado por defecto y solo para TMWE sin suplantar", () => {
    expect(homeQueuesEnabled(undefined, { isTmwe: true })).toBe(false);
    expect(homeQueuesEnabled("1", { isTmwe: true })).toBe(true);
    expect(homeQueuesEnabled("1", { isTmwe: false })).toBe(false);
    expect(homeQueuesEnabled("1", { isTmwe: true, impersonating: { id: 9069 } })).toBe(false);
  });
});
