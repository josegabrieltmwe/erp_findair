import { describe, expect, it } from "vitest";
import {
  incompleteErrorText,
  incompleteSkipText,
  INCOMPLETE_SKIP_REASON,
  isIncompleteRow,
  missingDetail,
  missingFieldLabel,
} from "./incompleteShipment";

/** Traductor falso con un diccionario: devuelve la propia clave si no la conoce (como vue-i18n). */
function fakeT(dict: Record<string, string>) {
  return (key: string, params?: Record<string, unknown>) => {
    const raw = dict[key];
    if (raw === undefined) return key;
    return raw.replace(/\{(\w+)\}/g, (_, k) => String(params?.[k] ?? ""));
  };
}

const t = fakeT({
  "listing.incomplete.title": "Expedición incompleta",
  "listing.incomplete.field.weight": "Peso",
  "listing.incomplete.field.supplier": "Proveedor",
  "listing.incomplete.missing": "Falta: {fields}",
});

describe("incompleteShipment", () => {
  it("solo las filas marcadas por el API llevan el icono", () => {
    expect(isIncompleteRow({ incomplete: true, missing: ["weight"] })).toBe(true);
    expect(isIncompleteRow({ incomplete: false, missing: [] })).toBe(false);
    expect(isIncompleteRow({})).toBe(false);
  });

  it("traduce cada código de dato faltante", () => {
    expect(missingFieldLabel("weight", t)).toBe("Peso");
  });

  it("un código sin traducción se muestra tal cual, no como clave i18n", () => {
    expect(missingFieldLabel("dato_nuevo", t)).toBe("dato_nuevo");
  });

  it("compone «Falta: …» con todos los datos, en orden", () => {
    expect(missingDetail(["weight", "supplier"], t)).toBe("Falta: Peso, Proveedor");
  });

  it("sin datos faltantes no hay detalle (el icono sale igual)", () => {
    expect(missingDetail([], t)).toBe("");
    expect(missingDetail(undefined, t)).toBe("");
  });

  it("el motivo del lote dice que está incompleta y qué falta", () => {
    expect(INCOMPLETE_SKIP_REASON).toBe("INCOMPLETE");
    expect(incompleteSkipText({ missing: ["weight", "supplier"] }, t)).toBe(
      "Expedición incompleta. Falta: Peso, Proveedor",
    );
    expect(incompleteSkipText({}, t)).toBe("Expedición incompleta");
    expect(incompleteSkipText(undefined, t)).toBe("Expedición incompleta");
  });

  it("reconoce el rechazo de la ficha en express (código + details) y en cargo (mensaje)", () => {
    const ex = incompleteErrorText({ error_code: "INCOMPLETE", details: { missing: ["weight"] } }, t);
    expect(ex).toContain("Peso");
    const cg = incompleteErrorText(
      { error: "Validation failed: INCOMPLETE: x; missing: weight,supplier" },
      t,
    );
    expect(cg).toContain("Peso");
    expect(cg).toContain("Proveedor");
    expect(incompleteErrorText({ error: "otra cosa", error_code: "UPDATE_ERROR" }, t)).toBeNull();
  });
});
