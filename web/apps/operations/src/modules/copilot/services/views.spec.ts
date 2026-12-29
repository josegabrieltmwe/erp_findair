import { describe, expect, it } from "vitest";
import { parseViews, rowTarget, toCsv, visibleRows } from "./views";

const view = {
  type: "table" as const,
  source: "api_platform_search",
  columns: ["id", "title"],
  rows: [
    { id: 10, title: "Beta" },
    { id: 9, title: "=HYPERLINK(1)" },
  ],
  total: 2,
  truncated: false,
};

describe("tablas del copiloto", () => {
  it("descarta lo que no sea una tabla con filas", () => {
    expect(parseViews([view, { type: "table", columns: [], rows: [] }, null])).toEqual([view]);
  });

  it("ordena como números y filtra", () => {
    expect(visibleRows(view, "", { column: "id", dir: 1 }).map((r) => r.id)).toEqual([9, 10]);
    expect(visibleRows(view, "beta", null)).toHaveLength(1);
  });

  it("el CSV no lleva fórmulas", () => {
    expect(toCsv(view.columns, view.rows)).toContain(`"'=HYPERLINK(1)"`);
  });

  it("solo abre filas que dicen qué son", () => {
    expect(rowTarget({ type: "cargo", id: 5 })?.name).toBe("cargo-detail");
    expect(rowTarget({ type: "otro", id: 5 })).toBeNull();
  });
});
