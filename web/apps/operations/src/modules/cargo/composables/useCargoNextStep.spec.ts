import { describe, expect, it } from "vitest";
import { cargoNextStep } from "./useCargoNextStep";

describe("cargoNextStep", () => {
  it("sin oferta enviada: enviar la oferta", () => {
    expect(cargoNextStep({ gestione: "N", offerta: "N" })?.key).toBe(
      "send_offer",
    );
    expect(cargoNextStep({ gestione: "F", offerta: "N" })?.key).toBe(
      "send_offer",
    );
    expect(cargoNextStep({})?.key).toBe("send_offer");
  });
  it("oferta enviada o vista: marcarla aceptada", () => {
    expect(cargoNextStep({ gestione: "O", offerta: "N" })?.key).toBe(
      "mark_accepted",
    );
    expect(cargoNextStep({ gestione: "O", offerta: "V" })?.key).toBe(
      "mark_accepted",
    );
  });
  it("aceptada: asignar MAWB solo si falta", () => {
    expect(cargoNextStep({ offerta: "A", AWB_forn: "" })?.key).toBe(
      "assign_awb",
    );
    expect(cargoNextStep({ offerta: "A", AWB_forn: null })?.key).toBe(
      "assign_awb",
    );
    expect(
      cargoNextStep({ offerta: "A", AWB_forn: "057-1234 5675" }),
    ).toBeNull();
  });
  it("rechazada: ningún paso", () => {
    expect(cargoNextStep({ gestione: "O", offerta: "R" })).toBeNull();
  });
});
