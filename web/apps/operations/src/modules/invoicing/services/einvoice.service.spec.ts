import { describe, expect, it, vi } from "vitest";

vi.mock("./http", () => ({ http: vi.fn() }));

import {
  MANUAL_SDI_STATES,
  buildSdiOverrideBody,
  buildSendEmailBody,
  ZIP_MAX_INVOICES,
  zipIds,
} from "./einvoice.service";

describe("buildSendEmailBody", () => {
  it("sin destinatarios elegidos no manda `to` (el API usa todos los del cliente)", () => {
    expect(buildSendEmailBody(7)).toEqual({ id: 7, send_email: 1 });
    expect(buildSendEmailBody(7, [])).toEqual({ id: 7, send_email: 1 });
    expect("to" in buildSendEmailBody(7, [])).toBe(false);
  });
  it("con un subconjunto lo manda tal cual", () => {
    expect(buildSendEmailBody(7, ["a@x.it"])).toEqual({
      id: 7,
      send_email: 1,
      to: ["a@x.it"],
    });
  });
});

describe("override manual del estado SDI", () => {
  it("solo estados de esito: no se puede fijar «Creada» ni «Transmitida» a mano", () => {
    expect([...MANUAL_SDI_STATES]).toEqual(["O", "K", "W"]);
  });
  it("el cuerpo lleva el motivo sin espacios sobrantes", () => {
    expect(buildSdiOverrideBody(5, "O", "  aceptada por PEC  ")).toEqual({
      id_fattura: 5,
      new_state: "O",
      response_message: "aceptada por PEC",
    });
  });
});

describe("zipIds", () => {
  it("quita repetidos, no válidos y respeta el orden", () => {
    expect(zipIds([3, "3", 0, -1, "x", 2, 1.5, "7"])).toEqual([3, 2, 7]);
  });
  it("no pasa del tope del API", () => {
    const many = Array.from({ length: 250 }, (_, i) => i + 1);
    expect(zipIds(many)).toHaveLength(ZIP_MAX_INVOICES);
    expect(zipIds(many)[ZIP_MAX_INVOICES - 1]).toBe(ZIP_MAX_INVOICES);
  });
});
