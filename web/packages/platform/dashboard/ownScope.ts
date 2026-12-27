/**
 * Las tarjetas de Inicio cuentan el ámbito del operador; el listado, para el personal TMWE, abre toda la red.
 * `scope=own` en el enlace hace que la lista enseñe lo mismo que contó la tarjeta.
 */
import { listViewMode } from "../platform/tmweSession";

const SCOPED_PAGES = new Set(["shipment-list", "cargo-list"]);

export function ownScopeQuery(
  page: string,
  query: Record<string, string>,
): Record<string, string> {
  return listViewMode() === "erp" && SCOPED_PAGES.has(page)
    ? { ...query, scope: "own" }
    : { ...query };
}
