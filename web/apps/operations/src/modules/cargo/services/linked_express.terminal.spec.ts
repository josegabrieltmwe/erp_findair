import { describe, expect, it } from "vitest";
import {
  fromCargoFailure,
  normalizeFromCargoResponse,
} from "@cargo/services/linked_express.service";

const missing = {
  success: false,
  error: "Terminal MXP sin dirección",
  error_code: "TERMINAL_ADDRESS_MISSING",
  details: {
    sigla: "MXP",
    exists: true,
    terminal_id: 5,
    can_suggest: true,
    side: "origin",
  },
};

describe("ajax_shipment_from_cargo: terminal sin dirección", () => {
  it("conserva el código y los detalles del terminal", () => {
    const r = normalizeFromCargoResponse(missing);
    expect(r.success).toBe(false);
    expect(r.error_code).toBe("TERMINAL_ADDRESS_MISSING");
    expect(r.terminal_missing).toEqual({
      sigla: "MXP",
      exists: true,
      terminal_id: 5,
      can_suggest: true,
      side: "origin",
    });
  });

  it("un error normal no trae terminal_missing", () => {
    const r = normalizeFromCargoResponse({
      success: false,
      error: "x",
      error_code: "CREATE_ERROR",
    });
    expect(r.error_code).toBe("CREATE_ERROR");
    expect(r.terminal_missing).toBeUndefined();
  });

  it("lee el cuerpo de un ApiError (4xx) sin depender de instanceof", () => {
    const r = fromCargoFailure({ status: 422, payload: missing });
    expect(r?.terminal_missing?.sigla).toBe("MXP");
  });

  it("un error sin cuerpo del API no se disfraza: devuelve null", () => {
    expect(fromCargoFailure(new Error("network"))).toBeNull();
    expect(fromCargoFailure({ status: 500, payload: "<html>" })).toBeNull();
  });
});
