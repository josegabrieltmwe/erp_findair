import { describe, expect, it } from "vitest";
import {
  autofacturaAction,
  canChooseOperazione,
  envioWarning,
  isTipoOperazione,
  type AutofacturaPreview,
} from "./autofattura.logic";

const base: AutofacturaPreview = {
  habilitada: true,
  generada: false,
  tipo_documento: "TD17",
  tipo_operazione: "SERVIZI",
  data_documento: "2026-12-01",
  aliquota: 22,
  imponibile: 100,
  imposta: 22,
  numero_previsto: "AF-1",
  avvisi: [],
};

describe("autofacturaAction", () => {
  it("genera si está habilitada y aún no existe", () => {
    expect(autofacturaAction(base)).toBe("generate");
  });
  it("descarga si ya existe, esté o no habilitada", () => {
    expect(autofacturaAction({ ...base, generada: true })).toBe("download");
    expect(
      autofacturaAction({ ...base, generada: true, habilitada: false }),
    ).toBe("download");
  });
  it("no hace nada si la función no está habilitada para el partner", () => {
    expect(autofacturaAction({ ...base, habilitada: false })).toBe("disabled");
  });
});

describe("tipo de operación", () => {
  it("solo se elige antes de generar", () => {
    expect(canChooseOperazione(base)).toBe(true);
    expect(canChooseOperazione({ ...base, generada: true })).toBe(false);
    expect(canChooseOperazione(null)).toBe(false);
  });
  it("solo SERVIZI o BENI", () => {
    expect(isTipoOperazione("BENI")).toBe(true);
    expect(isTipoOperazione("beni")).toBe(false);
    expect(isTipoOperazione("")).toBe(false);
  });
});

describe("envioWarning", () => {
  it("avisa si no entró en la cola de envíos", () => {
    expect(
      envioWarning({ envio: { disponible: false, mensaje: "sin canal" } }),
    ).toBe("sin canal");
    expect(envioWarning({ envio: { disponible: false } })).toBe("");
  });
  it("nada si entró o no hay dato", () => {
    expect(envioWarning({ envio: { disponible: true } })).toBeNull();
    expect(envioWarning({})).toBeNull();
  });
});
