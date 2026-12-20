import { describe, expect, it } from "vitest";
import type { NormalizedRate } from "@cargo/services/flight_search.service";
import {
  notesOf,
  notesSummary,
  parseRealtimeRemarks,
  severityOf,
} from "./rateNotes";

const rate = (o: Record<string, unknown>): NormalizedRate =>
  ({
    airline_code: "LH",
    source: "published",
    ...o,
  }) as unknown as NormalizedRate;

describe("rateNotes · published", () => {
  it("nota libre de la tarifa", () => {
    const n = notesOf(
      rate({
        notes:
          "Rates may change without prior notice // Rates do not guarantee confirmation of space",
      }),
    );
    expect(n).toHaveLength(1);
    expect(n[0].originKey).toBe("cargo.flight.note_origin_rate");
  });

  it("condiciones de recargo si, 'Included' no", () => {
    const n = notesOf(
      rate({
        surcharges: [
          { code: "FSC", notes: "Included" },
          { code: "SSC", notes: "Included" },
          { code: "WAR", notes: "XD - cao flights" },
          { code: "CCC", notes: "MAWB 10 EUR per M-AWB" },
        ],
      }),
    );
    expect(n.map((x) => x.scope)).toEqual(["WAR", "CCC"]);
  });

  it("sin notas: lista vacia, y 'None' de promo no cuenta", () => {
    expect(
      notesOf(rate({ notes: "  ", validity: { promo_text: "None" } })),
    ).toEqual([]);
  });

  it("promocion", () => {
    const n = notesOf(rate({ validity: { promo_text: "PROMO" } }));
    expect(n[0]).toMatchObject({ text: "PROMO", severity: "info" });
  });
});

describe("rateNotes · realtime", () => {
  const raw =
    "MXP : Export:A319: max. weight per piece: 100Kg.:Export:No shipments C/T1/T2/Carnet-ATA on truck LH7479S day 6 MXP-FRA.,BOS : Import:Shipments of alcohol are prohibited on trucks operated in the US; CA; MX.";

  it("separa por estacion y por Export/Import", () => {
    const n = parseRealtimeRemarks(raw);
    expect(n).toHaveLength(3);
    expect(n[0]).toMatchObject({ scope: "MXP", direction: "export" });
    expect(n[0].text).toContain("max. weight per piece: 100Kg");
    expect(n[2]).toMatchObject({ scope: "BOS", direction: "import" });
    expect(n[2].text).toContain("alcohol are prohibited");
  });

  it("lee remarks envuelto en {value}", () => {
    const n = notesOf(
      rate({
        source: "realtime",
        remarks: { value: "MIA : Import:Shipments of alcohol are prohibited." },
      }),
    );
    expect(n).toHaveLength(1);
    expect(n[0].severity).toBe("warning");
  });

  it("additionalInformation: revision manual por capacidad", () => {
    const n = notesOf(
      rate({
        source: "realtime",
        additionalInformation: {
          information: [
            {
              key: { value: "Capacity:" },
              value: {
                value:
                  "Automatic confirmation is not possible and needs manual assessment due to capacity reasons",
              },
            },
          ],
        },
      }),
    );
    expect(n[0]).toMatchObject({ scope: "Capacity", severity: "warning" });
  });

  it("duplicados fuera", () => {
    const n = notesOf(
      rate({
        source: "realtime",
        remarks: { value: "MIA : Import:Same text.,MIA : Import:Same text." },
      }),
    );
    expect(n).toHaveLength(1);
  });
});

describe("rateNotes · KLM", () => {
  it("klm_quote: carrierRemarks", () => {
    const n = notesOf(
      rate({
        source: "klm_quote",
        quote_data: {
          carrierRemarks: [
            {
              type: "INFORMATION",
              text: "KL-8972-CPT-JNB South African customs require COMMERCIAL INVOICES",
            },
          ],
        },
      }),
    );
    expect(n).toHaveLength(1);
    expect(n[0]).toMatchObject({
      originKey: "cargo.flight.note_origin_carrier",
      severity: "warning",
    });
  });

  it("klm (rates) no inventa notas", () => {
    expect(
      notesOf(
        rate({ source: "klm", product: { productLabelText: "General" } }),
      ),
    ).toEqual([]);
  });
});

describe("rateNotes · resumen y severidad", () => {
  it("severidad", () => {
    expect(severityOf("IBC containers are NOT accepted by some truckers")).toBe(
      "warning",
    );
    expect(severityOf("Rates valid from all stations via EU flights")).toBe(
      "info",
    );
  });

  it("resumen cuenta avisos", () => {
    const s = notesSummary([
      { text: "a", severity: "warning", originKey: "x" },
      { text: "b", severity: "info", originKey: "x" },
    ]);
    expect(s).toEqual({ count: 2, warnings: 1 });
  });
});
