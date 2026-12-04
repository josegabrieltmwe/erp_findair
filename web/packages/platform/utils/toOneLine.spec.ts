import { describe, expect, it } from "vitest";
import { toOneLine } from "./html";

describe("toOneLine", () => {
  it("convierte <br> y saltos de línea en un espacio", () => {
    expect(toOneLine("Calle 4<br>Planta 8ª<br>")).toBe("Calle 4 Planta 8ª");
    expect(toOneLine("Castle Donington\nEast Midlands\n")).toBe("Castle Donington East Midlands");
    expect(toOneLine(undefined)).toBe("");
  });
});
