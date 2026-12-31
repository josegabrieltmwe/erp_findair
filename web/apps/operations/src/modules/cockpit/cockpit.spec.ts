import { describe, expect, it } from "vitest";
import { queueActions } from "@/modules/home/queue/queue_catalog";
import { parseShipmentListQuery } from "@shipment/stores/shipment_list.store";
import { queueFromIndicator } from "@/modules/giacenze/queues";
import es from "./locales/es.json";
import { areaGroups, cockpitEnabled, COCKPIT_AREAS, COCKPIT_QUEUES, sumCounts } from "./catalog";

describe("catálogo del cockpit", () => {
  it("tiene las 47 colas, sin claves repetidas y todas con texto", () => {
    expect(COCKPIT_QUEUES).toHaveLength(47);
    expect(new Set(COCKPIT_QUEUES.map((q) => q.key)).size).toBe(47);
    for (const q of COCKPIT_QUEUES) expect(es.cockpit.queue, q.key).toHaveProperty(q.key);
    for (const a of COCKPIT_AREAS) for (const g of areaGroups(a)) expect(es.cockpit.group, g).toHaveProperty(g);
  });

  it("el listado no convierte ningún filtro de envíos en «todos»", () => {
    for (const q of COCKPIT_QUEUES.filter((x) => x.kind === "shipment")) {
      const state = parseShipmentListQuery(q.tile.link.query) as unknown as Record<string, unknown>;
      for (const [k, v] of Object.entries(q.tile.link.query)) expect(state[k], q.key).toBe(v);
    }
  });

  it("cada cola de giacenze tiene su filtro", () => {
    for (const q of COCKPIT_QUEUES.filter((x) => x.kind === "giacenze"))
      expect(queueFromIndicator(q.tile.link.query.indicator), q.key).not.toBeNull();
  });

  it("suma solo lo accionable y sin datos dice n/d, no cero", () => {
    const quotes = COCKPIT_QUEUES.filter((q) => q.group === "quotes");
    expect(sumCounts(quotes, { toqt: 4, inqt: 1, clwt: 7000, qtko: 3000 })).toBe(5);
    expect(sumCounts(quotes, { toqt: null })).toBeNull();
  });

  it("las acciones por lote del cockpit existen en el listado de su cola", () => {
    for (const q of COCKPIT_QUEUES.filter((x) => x.actions))
      expect(queueActions(q.tile, q.actions), q.key).toEqual(q.actions);
  });

  it("solo se enciende con el interruptor, para personal TMWE sin suplantar", () => {
    expect(cockpitEnabled("1", { isTmwe: true })).toBe(true);
    expect(cockpitEnabled(undefined, { isTmwe: true })).toBe(false);
    expect(cockpitEnabled("1", { isTmwe: false })).toBe(false);
    expect(cockpitEnabled("1", { isTmwe: true, impersonating: { id: 1 } })).toBe(false);
  });
});
