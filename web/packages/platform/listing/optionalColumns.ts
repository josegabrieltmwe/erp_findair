import type { DataTableHeader } from "./types";

export interface OptionalColumnsContext {
  /** Columnas que solo tienen sentido para el personal (el API no manda sus datos a un cliente). */
  staffOnly: readonly string[];
  /** El API mandó datos de proveedor en las filas: quien mira es personal o partner. */
  staff: boolean;
  /** Columnas que se ocultan primero cuando la pantalla es estrecha. */
  secondary: readonly string[];
  narrow: boolean;
}

export function filterOptionalColumns(
  headers: readonly DataTableHeader[],
  context: OptionalColumnsContext,
): DataTableHeader[] {
  return headers.filter(
    (header) =>
      (context.staff || !context.staffOnly.includes(header.key)) &&
      (!context.narrow || !context.secondary.includes(header.key)),
  );
}
