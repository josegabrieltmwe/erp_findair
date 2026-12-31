import { describe, expect, it } from "vitest";
import { nextShipmentStep } from "./shipmentNextStep";

describe("nextShipmentStep", () => {
  it("sin datos no sugiere nada", () => {
    expect(nextShipmentStep(null)).toBe("done");
  });

  it("una oferta no tiene paso", () => {
    expect(nextShipmentStep({ controllata: "O" })).toBe("done");
  });

  it("primero se controla", () => {
    expect(nextShipmentStep({ controllata: "N", AWB_forn: "" })).toBe("check");
  });

  it("controlada y sin AWB: generar", () => {
    expect(nextShipmentStep({ controllata: "S", AWB_forn: "" })).toBe("generate_awb");
  });

  it("con AWB pero sin fecha de entrega al courier: etiqueta", () => {
    expect(
      nextShipmentStep({ controllata: "S", AWB_forn: "123", data_corriere: "0000-00-00" }),
    ).toBe("print_label");
  });

  it("entregada al courier: seguir el tracking", () => {
    expect(
      nextShipmentStep({ controllata: "S", AWB_forn: "123", data_corriere: "2026-12-31" }),
    ).toBe("track");
  });

  it("entregada y sin factura: facturar", () => {
    expect(
      nextShipmentStep({ controllata: "S", AWB_forn: "123", data_corriere: "2026-12-30", consegna_stato: "C" }),
    ).toBe("invoice");
  });

  it("facturada: nada", () => {
    expect(nextShipmentStep({ controllata: "S", consegna_data: "2026-12-31", id_fattura_a: "55" })).toBe("done");
  });
});
