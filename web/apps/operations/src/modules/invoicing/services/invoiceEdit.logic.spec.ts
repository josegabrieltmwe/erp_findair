import { describe, expect, it } from "vitest";
import {
  buildHeaderPatch,
  buildLinePatch,
  draftFromLine,
  emptyLineDraft,
  isEditableLine,
  isValidYmd,
  nextVat,
  parseAmount,
  round2,
  sameFiscalYear,
  validateLineDraft,
  vatAmount,
} from "./invoiceEdit.logic";

const line = {
  id: 7,
  tipo_record: "M",
  descriz: "Envío",
  descrizEN: null,
  importo_netto: 100,
  importo_iva: 22,
  aliquota_iva: 22,
  cod_iva: "A1",
};

describe("qué líneas se pueden editar", () => {
  it("solo cargo M/C; no cliente, resumen de IVA ni fuel", () => {
    expect(isEditableLine({ tipo_record: "M" })).toBe(true);
    expect(isEditableLine({ tipo_record: "C" })).toBe(true);
    for (const t of ["A", "N", "F", "FM", "P"]) {
      expect(isEditableLine({ tipo_record: t })).toBe(false);
    }
  });
});

describe("importes", () => {
  it("redondea a céntimos", () => {
    expect(round2(1.005)).toBe(1.01);
    expect(round2(0.1 + 0.2)).toBe(0.3);
  });
  it("IVA = neto × tarifa; sin tarifa es 0", () => {
    expect(vatAmount(100, 22)).toBe(22);
    expect(vatAmount(33.33, 22)).toBe(7.33);
    expect(vatAmount(100, null)).toBe(0);
    expect(vatAmount(100, 0)).toBe(0);
    expect(vatAmount(NaN, 22)).toBe(0);
  });
  it("acepta coma decimal y rechaza texto", () => {
    expect(parseAmount("12,5")).toBe(12.5);
    expect(parseAmount(" 3 ")).toBe(3);
    expect(parseAmount("")).toBeNull();
    expect(parseAmount("abc")).toBeNull();
    expect(parseAmount(null)).toBeNull();
  });
});

describe("formulario de línea", () => {
  it("una línea vacía no es válida", () => {
    const e = validateLineDraft(emptyLineDraft());
    expect(e.descriz).toBe("required");
    expect(e.importo_netto).toBe("number");
  });
  it("tarifa fuera de 0–100 es error; vacía vale (exenta)", () => {
    const d = { ...emptyLineDraft(), descriz: "x", importo_netto: "10" };
    expect(validateLineDraft({ ...d, aliquota_iva: "" })).toEqual({});
    expect(validateLineDraft({ ...d, aliquota_iva: "101" }).aliquota_iva).toBe(
      "rate",
    );
    expect(validateLineDraft({ ...d, aliquota_iva: "-1" }).aliquota_iva).toBe(
      "rate",
    );
  });
  it("el IVA se recalcula al cambiar neto/tarifa salvo que se haya fijado a mano", () => {
    const base = {
      ...emptyLineDraft(),
      importo_netto: "200",
      aliquota_iva: "22",
    };
    expect(nextVat(base)).toBe(44);
    expect(nextVat({ ...base, ivaManual: true, importo_iva: "40" })).toBe("40");
  });
  it("una línea existente conserva su IVA al abrirla", () => {
    const d = draftFromLine(line);
    expect(d.ivaManual).toBe(true);
    expect(nextVat(d)).toBe(22);
  });
  it("el cuerpo lleva números redondeados y vacíos como null", () => {
    const d = {
      ...emptyLineDraft(),
      descriz: " Fuel ",
      importo_netto: "10,555",
      aliquota_iva: "22",
      importo_iva: "",
      cod_iva: " ",
    };
    expect(buildLinePatch(d)).toEqual({
      descriz: "Fuel",
      descrizEN: null,
      importo_netto: 10.56,
      importo_iva: 2.32,
      aliquota_iva: 22,
      cod_iva: null,
    });
  });
});

describe("cabecera", () => {
  const orig = { data_fattura: "2026-12-10", descriz: "A", note: "" };
  it("solo manda lo que cambió", () => {
    expect(buildHeaderPatch(orig, { ...orig })).toEqual({});
    expect(buildHeaderPatch(orig, { ...orig, note: "n" })).toEqual({
      note: "n",
    });
    expect(
      buildHeaderPatch(orig, {
        ...orig,
        data_fattura: "2026-12-11",
        descriz: "B",
      }),
    ).toEqual({ data_fattura: "2026-12-11", descriz: "B" });
  });
  it("la fecha no cambia de año fiscal y debe ser una fecha real", () => {
    expect(sameFiscalYear("2026-12-10", "2026-01-02")).toBe(true);
    expect(sameFiscalYear("2026-12-10", "2027-01-02")).toBe(false);
    expect(isValidYmd("2026-02-28")).toBe(true);
    expect(isValidYmd("2026-02-30")).toBe(false);
    expect(isValidYmd("10/12/2026")).toBe(false);
  });
});
