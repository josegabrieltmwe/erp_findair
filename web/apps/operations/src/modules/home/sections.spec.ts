import { describe, expect, it } from "vitest";
import { HOME_TAB_SECTIONS, sectionFromHash } from "@/modules/home/sections";

describe("pestañas de Inicio", () => {
  it("son las secciones con indicadores, sin un nivel «Indicadores» en medio", () => {
    expect(HOME_TAB_SECTIONS.map((s) => s.id)).toEqual([
      "morning",
      "operations_in",
      "operations_out",
      "assistance",
      "warehouse",
      "commercial",
    ]);
  });

  it("el ancla elige la pestaña; sin ancla o con una desconocida, la primera", () => {
    expect(sectionFromHash("#warehouse")).toBe("warehouse");
    expect(sectionFromHash("")).toBe("morning");
    expect(sectionFromHash("#nada")).toBe("morning");
  });
});
