import { describe, expect, it } from "vitest";
import { filterOptionalColumns } from "@shared/listing/optionalColumns";
import { offerState } from "./offerState";

const headers = ["id", "carrier", "notes"].map((key) => ({ title: key, key }));
const keys = (staff: boolean, narrow: boolean) =>
  filterOptionalColumns(headers, {
    staffOnly: ["carrier"],
    staff,
    secondary: ["carrier", "notes"],
    narrow,
  }).map((h) => h.key);

describe("columnas opcionales de los listados", () => {
  it("un cliente no ve las de personal", () => {
    expect(keys(false, false)).toEqual(["id", "notes"]);
  });
  it("en pantalla estrecha se ocultan las secundarias", () => {
    expect(keys(true, false)).toEqual(["id", "carrier", "notes"]);
    expect(keys(true, true)).toEqual(["id"]);
  });
});

describe("estado de la oferta", () => {
  it("la respuesta del cliente manda sobre la gestión", () => {
    expect(offerState({ stato: "A", gestione: "O" })?.key).toBe("accepted");
    expect(offerState({ stato: "R", gestione: "N" })?.key).toBe("rejected");
  });
  it("sin respuesta, dice en qué punto está", () => {
    expect(offerState({ stato: "N", gestione: "N" })?.key).toBe("to_quote");
    expect(offerState({ stato: "N", gestione: "F" })?.key).toBe("quoting");
    expect(offerState({ stato: "N", gestione: "O" })?.key).toBe("sent");
    expect(offerState({ stato: "V", gestione: "O" })?.key).toBe("viewed");
    expect(offerState({ stato: "", gestione: "" })).toBeNull();
  });
});
