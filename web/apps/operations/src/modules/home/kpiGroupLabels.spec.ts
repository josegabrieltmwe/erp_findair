import { describe, expect, it } from "vitest";
import { HOME_KPI_CATALOG, slugifyGroup } from "../../../../../packages/platform/dashboard/home_kpi_catalog";
import de from "./locales/de.json";
import en from "./locales/en.json";
import es from "./locales/es.json";
import it_ from "./locales/it.json";
import nl from "./locales/nl.json";

// kpiGroupLabel() busca `kpi.group.<slug>` (clave dinamica, check:i18n no la ve):
// si falta, el chip del listado y la home muestran el texto del catalogo.
describe("nombres de grupo de los indicadores", () => {
  it.each(Object.entries({ de, en, es, it: it_, nl }))("%s tiene todos los grupos", (_lang, messages) => {
    const kpi = (messages as unknown as { kpi: { group?: Record<string, string> } }).kpi;
    const translated = { ...kpi.group };
    const missing = HOME_KPI_CATALOG.map((k) => slugifyGroup(k.group)).filter((s) => !translated[s]);
    expect([...new Set(missing)]).toEqual([]);
  });
});
