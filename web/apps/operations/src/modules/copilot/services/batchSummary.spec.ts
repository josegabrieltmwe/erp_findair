import { describe, expect, it } from "vitest";
import type { AiExtractResult } from "@shared/ai-extract/aiExtract.service";
import { describeBatchItem } from "./batchSummary";

const r = (
  extracted: Record<string, unknown>,
  warnings: string[] = [],
): AiExtractResult => ({
  extracted,
  warnings,
  missingFields: [],
});

describe("describeBatchItem", () => {
  it("resume origen, destino, peso y bultos", () => {
    const info = describeBatchItem(
      r({
        departure: { city: "Milano", terminal: "MXP", country: "IT" },
        destination: { city: "Dubai", terminal: "DXB", country: "AE" },
        parcel_info: { total_weight: 4314, parcel_count: 6 },
      }),
    );
    expect(info).toMatchObject({
      origin: "Milano (MXP), IT",
      destination: "Dubai (DXB), AE",
      weightKg: 4314,
      pieces: 6,
      missingOrigin: false,
      missingDestination: false,
    });
  });

  it("un origen vacío se marca como que falta (no se inventa)", () => {
    const info = describeBatchItem(
      r({
        departure: { city: "", terminal: "", country: "" },
        destination: { city: "Dubai", country: "AE" },
      }),
    );
    expect(info.origin).toBe("");
    expect(info.missingOrigin).toBe(true);
    expect(info.destination).toBe("Dubai, AE");
  });

  it("tolera datos ausentes, pesos con coma y números no válidos", () => {
    const info = describeBatchItem(
      r({ parcel_info: { total_weight: "12,5", parcel_count: 0 } }, ["aviso"]),
    );
    expect(info.weightKg).toBe(12.5);
    expect(info.pieces).toBeUndefined();
    expect(info.missingOrigin).toBe(true);
    expect(info.missingDestination).toBe(true);
    expect(info.warnings).toEqual(["aviso"]);
  });
});
