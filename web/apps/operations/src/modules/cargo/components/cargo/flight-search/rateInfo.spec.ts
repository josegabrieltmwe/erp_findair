import { describe, expect, it } from "vitest";
import * as mdi from "@mdi/js";
import type { NormalizedRate } from "@cargo/services/flight_search.service";
import {
  RATE_INFO_ICONS,
  aircraftOf,
  expensiveBaseTier,
  goodsOf,
  rateTypeOf,
} from "./rateInfo";

const rate = (o: Record<string, unknown>): NormalizedRate =>
  ({
    airline_code: "EK",
    source: "published",
    _chargeable_weight_n: 8477,
    _rate_per_kg_n: 0,
    ...o,
  }) as unknown as NormalizedRate;

const toMdiExport = (icon: string): string =>
  "mdi" +
  icon
    .replace(/^mdi-/, "")
    .split("-")
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
    .join("");

describe("rateInfo · iconos", () => {
  it("cada icono usado existe en @mdi/js (si no, se pinta un recuadro vacio)", () => {
    const missing = RATE_INFO_ICONS.filter(
      (i) => !(toMdiExport(i) in (mdi as Record<string, unknown>)),
    );
    expect(missing).toEqual([]);
  });
});

describe("rateInfo · tipo", () => {
  it("published y realtime se distinguen por rotulo, icono y banda", () => {
    const p = rateTypeOf("published");
    const r = rateTypeOf("realtime");
    expect(p.chip).toBe("PUBLISHED");
    expect(r.chip).toBe("REAL TIME");
    expect(p.icon).not.toBe(r.icon);
    expect(p.bandClass).not.toBe(r.bandClass);
  });

  it("KLM tiene tarifa y cotizacion distintas; lo desconocido cae en published", () => {
    expect(rateTypeOf("klm").key).toBe("klm_rates");
    expect(rateTypeOf("klm_quote").key).toBe("klm_quote");
    expect(rateTypeOf("loquesea").key).toBe("published");
  });
});

describe("rateInfo · avion", () => {
  it("published sin dato de avion: hasData false, no se inventa nada", () => {
    const a = aircraftOf(rate({ flight_info: { plane: "", days: "" } }));
    expect(a.hasData).toBe(false);
    expect(a.items).toEqual([]);
  });

  it("published con tipo de fuselaje", () => {
    const a = aircraftOf(rate({ flight_info: { plane: "FREIGHTER,WB" } }));
    expect(a.items.map((i) => i.code)).toEqual(["FREIGHTER", "WB"]);
    expect(a.freighter).toBe(true);
  });

  it("realtime: 359 es A350-900 y RFC es camion", () => {
    const a = aircraftOf(
      rate({ source: "realtime", vehicles: ["RFC", "359"] }),
    );
    expect(a.items[0]).toMatchObject({ kind: "truck" });
    expect(a.items[1]).toMatchObject({ code: "359", label: "Airbus A350-900" });
  });

  it("un codigo desconocido se muestra en bruto", () => {
    const a = aircraftOf(rate({ source: "realtime", vehicles: ["ZZ9"] }));
    expect(a.items[0]).toMatchObject({
      code: "ZZ9",
      label: "ZZ9",
      kind: "unknown",
    });
  });

  it("KLM: aircraft_type de los tramos, sin duplicados", () => {
    const a = aircraftOf(
      rate({
        source: "klm",
        segments: [{ aircraft_type: "RFS" }, { aircraft_type: "RFS" }],
      }),
    );
    expect(a.items).toHaveLength(1);
    expect(a.items[0].kind).toBe("truck");
  });
});

describe("rateInfo · mercancia", () => {
  it("clasifica DGR en todas sus formas", () => {
    for (const code of [
      "DGR",
      "CAO",
      "PAX",
      "RXS",
      "RMD",
      "REQ",
      "RRY",
      "ELI",
      "ELM",
    ]) {
      expect(goodsOf(rate({ service: { code } })).isDgr, code).toBe(true);
    }
  });

  it("carga general y especiales no peligrosas no son DGR", () => {
    for (const code of ["GEN", "GCR", "VAL", "PIL", "PER", "AVI"]) {
      expect(goodsOf(rate({ service: { code } })).isDgr, code).toBe(false);
    }
  });

  it("RRY es radiactiva y un codigo nuevo cae en especial", () => {
    expect(goodsOf(rate({ service: { code: "RRY" } })).group).toBe(
      "radioactive",
    );
    expect(goodsOf(rate({ service: { code: "XYZ" } })).group).toBe("special");
  });

  it("sin servicio (realtime) es carga general", () => {
    expect(goodsOf(rate({ source: "realtime" })).group).toBe("general");
  });
});

describe("rateInfo · tarifa especial cara", () => {
  const bp = (key: string, price: number) => ({
    pricing: { applied_breakpoint: { key, label: "Base (0 Kg)", price } },
  });

  it("RRY de Emirates: tramo base a 29,50 EUR/kg con 8 477 kg se marca", () => {
    const f = expensiveBaseTier(rate(bp("N", 29.5)));
    expect(f).toEqual({ perKg: 29.5, breakpointLabel: "Base (0 Kg)" });
  });

  it("tramo de volumen (q1000) no se marca aunque el kilo sea alto", () => {
    expect(expensiveBaseTier(rate(bp("q1000", 29.5)))).toBeNull();
  });

  it("tramo base barato o carga ligera no se marca", () => {
    expect(expensiveBaseTier(rate(bp("N", 2)))).toBeNull();
    expect(
      expensiveBaseTier(rate({ ...bp("N", 29.5), _chargeable_weight_n: 50 })),
    ).toBeNull();
  });

  it("solo aplica a published", () => {
    expect(
      expensiveBaseTier(rate({ ...bp("N", 29.5), source: "realtime" })),
    ).toBeNull();
  });
});
