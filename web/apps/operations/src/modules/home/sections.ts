/** Secciones del cuadro de mando que se ven como pestañas de Inicio, junto a «Hoy». */
import {
  HOME_KPI_CATALOG,
  groupKpisBySection,
  type HomeSectionId,
  type KpiCategory,
} from '@shared/dashboard/home_kpi_catalog';

export const HOME_CATEGORIES: KpiCategory[] = [
  'cargo_lifecycle',
  'cargo_in_transit',
  'courier_ops_in',
  'courier_ops_out',
  'assist',
  'warehouse',
  'commercial_leads',
  'tracking_indicators',
];

export const HOME_TAB_SECTIONS = groupKpisBySection(
  HOME_KPI_CATALOG.filter((k) => HOME_CATEGORIES.includes(k.category)),
).map((entry) => entry.section);

/** Sección pedida en el ancla de la URL; la primera si no hay o no existe. */
export function sectionFromHash(hash: string): HomeSectionId {
  const id = hash.replace(/^#/, '');
  return HOME_TAB_SECTIONS.find((s) => s.id === id)?.id ?? HOME_TAB_SECTIONS[0].id;
}
