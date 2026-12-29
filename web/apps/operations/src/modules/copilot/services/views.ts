/**
 * Tablas que manda el servidor (`views[]` de copilot_chat): validación, orden, filtro y CSV. Sin DOM.
 */
import type { CopilotTableView } from "../types";

export type Row = CopilotTableView["rows"][number];

export function parseViews(raw: unknown): CopilotTableView[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((v): v is CopilotTableView => {
    const view = v as Partial<CopilotTableView> | null;
    return (
      !!view &&
      view.type === "table" &&
      Array.isArray(view.columns) &&
      view.columns.every((c) => typeof c === "string") &&
      Array.isArray(view.rows) &&
      view.rows.length > 0 &&
      view.rows.every((r) => !!r && typeof r === "object")
    );
  });
}

export function visibleRows(
  view: CopilotTableView,
  filter: string,
  sort: { column: string; dir: 1 | -1 } | null,
): Row[] {
  const needle = filter.trim().toLowerCase();
  const rows = needle
    ? view.rows.filter((r) =>
        view.columns.some((c) =>
          String(r[c] ?? "")
            .toLowerCase()
            .includes(needle),
        ),
      )
    : [...view.rows];
  if (sort) {
    rows.sort(
      (a, b) =>
        sort.dir *
        String(a[sort.column] ?? "").localeCompare(
          String(b[sort.column] ?? ""),
          undefined,
          { numeric: true },
        ),
    );
  }
  return rows;
}

/** Una celda que empieza por = + - @ sería una fórmula al abrirla en una hoja de cálculo. */
function csvCell(value: unknown): string {
  let text = String(value ?? "");
  if (/^[=+\-@\t\r]/.test(text) && !/^-?\d+([.,]\d+)?$/.test(text)) {
    text = `'${text}`;
  }
  return `"${text.replace(/"/g, '""')}"`;
}

export function toCsv(columns: string[], rows: Row[]): string {
  return [columns, ...rows.map((r) => columns.map((c) => r[c]))]
    .map((line) => line.map(csvCell).join(";"))
    .join("\r\n");
}

/** Pantalla del ERP de una fila, si la fila dice qué es. */
export function rowTarget(
  row: Row,
): { name: string; params: { id: string } } | null {
  const names: Record<string, string> = {
    cargo: "cargo-detail",
    shipment: "shipment-detail",
    anagrafica: "anagrafica-detail",
  };
  const name = names[String(row.type ?? "")];
  const id = String(row.id ?? "");
  return name && /^\d+$/.test(id) ? { name, params: { id } } : null;
}
