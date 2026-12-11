import { describe, expect, it } from "vitest";
import { airportRequiredKey, missingAirportSides } from "./airportRequired";

describe("airportRequired", () => {
  it("la recogida solo exige el origen", () => {
    expect(missingAirportSides({ terminal_dest: "JFK" }, "P")).toEqual([
      "origin",
    ]);
    expect(missingAirportSides({ terminal_part: "MXP" }, "P")).toEqual([]);
  });
  it("la entrega solo exige el destino", () => {
    expect(missingAirportSides({ terminal_part: "MXP" }, "D")).toEqual([
      "destination",
    ]);
  });
  it("el handler exige ambos y los espacios cuentan como vacío", () => {
    expect(missingAirportSides({ terminal_part: " " }, "H")).toEqual([
      "origin",
      "destination",
    ]);
    expect(missingAirportSides(null, "H")).toEqual(["origin", "destination"]);
  });
  it("clave de texto según lo que falte", () => {
    expect(airportRequiredKey([])).toBeNull();
    expect(airportRequiredKey(["origin"])).toBe("cargo.airportrequired.origin");
    expect(airportRequiredKey(["origin", "destination"])).toBe(
      "cargo.airportrequired.both",
    );
  });
});
