/**
 * Filtros y grupos de columnas de la lista de servicios (paridad con la lista de `fnt_serv` del legado).
 * Lógica pura, sin Vue, para poder probarla.
 */
import type { CarrierService } from './supplierService.service';
import { fieldsOfGroup, TMWE_FORNITORE_ID } from './serviceFields';

export interface ServiceListFilters {
  search: string;
  carrier: number | null;
  tipo: string;
  geozona: string;
  way: string;
  origin: string;
  zone_subzone: string;
  prioritario: string;
  livello: string;
  master: string;
  manuale: string;
  utilizza: string;
  lst_gest: string;
  anche_API: string;
  listini: '' | 'yes' | 'no';
  linked: string;
  /** Id de un servicio base: muestra él y sus variantes por país. */
  family: string;
  goodsField: string;
  goodsValue: string;
  includeTmwe: boolean;
}

export function emptyFilters(): ServiceListFilters {
  return {
    search: '', carrier: null, tipo: '', geozona: '', way: '', origin: '', zone_subzone: '', prioritario: '',
    livello: '', master: '', manuale: '', utilizza: '', lst_gest: '', anche_API: '', listini: '', linked: '', family: '',
    goodsField: '', goodsValue: '', includeTmwe: false,
  };
}

/** Filtros distintos del valor vacío (para el contador y el botón «limpiar»). */
export function activeFilterCount(f: ServiceListFilters): number {
  const base = emptyFilters();
  return (Object.keys(base) as (keyof ServiceListFilters)[]).filter((k) => f[k] !== base[k]).length;
}

const eq = (value: unknown, wanted: string): boolean => wanted === '' || String(value ?? '') === wanted;

export function applyServiceFilters(list: CarrierService[], f: ServiceListFilters): CarrierService[] {
  const s = f.search.trim().toLowerCase();
  const linked = f.linked.trim().toLowerCase();
  return list.filter((sv) => {
    if (!f.includeTmwe && Number(sv.id_fornitore) === TMWE_FORNITORE_ID) return false;
    if (f.carrier && Number(sv.id_fornitore) !== f.carrier) return false;
    if (s) {
      const hay = `${sv.id} ${sv.descr ?? ''} ${sv.fornitore_nome ?? ''}`.toLowerCase();
      if (!hay.includes(s)) return false;
    }
    if (!eq(sv.tipo, f.tipo) || !eq(sv.geozona, f.geozona) || !eq(sv.way, f.way)) return false;
    if (f.origin && String(sv.from_paese_iso ?? '').toUpperCase() !== f.origin.trim().toUpperCase()) return false;
    if (!eq(sv.zone_subzone, f.zone_subzone) || !eq(sv.prioritario, f.prioritario) || !eq(sv.livello, f.livello)) return false;
    if (!eq(sv.master, f.master) || !eq(sv.manuale, f.manuale) || !eq(sv.utilizza, f.utilizza)) return false;
    if (!eq(sv.lst_gest, f.lst_gest) || !eq(sv.anche_API, f.anche_API)) return false;
    const n = Number(sv.n_listini ?? 0);
    if (f.listini === 'yes' && n === 0) return false;
    if (f.listini === 'no' && n > 0) return false;
    if (linked && !`${sv.id_servizio ?? ''} ${sv.servizio_cliente ?? ''}`.toLowerCase().includes(linked)) return false;
    const fam = f.family.trim();
    if (fam && String(sv.id) !== fam && String(sv.variante_id_servizio ?? '') !== fam) return false;
    if (f.goodsField && f.goodsValue && String(sv[f.goodsField] ?? '') !== f.goodsValue) return false;
    return true;
  });
}

export type ColumnGroupId = 'config' | 'limits' | 'goods' | 'suppl';

export interface ColumnDef {
  key: string;
  kind: 'text' | 'switch' | 'tri' | 'number';
}

/** Columnas opcionales de la rejilla; las básicas (id, descripción, proveedor, tipo…) van siempre. */
export const COLUMN_GROUPS: Record<ColumnGroupId, ColumnDef[]> = {
  config: [
    { key: 'way', kind: 'text' }, { key: 'zone_subzone', kind: 'text' }, { key: 'prioritario', kind: 'text' },
    { key: 'livello', kind: 'text' }, { key: 'utilizza', kind: 'switch' }, { key: 'master', kind: 'switch' },
    { key: 'manuale', kind: 'switch' }, { key: 'lst_gest', kind: 'switch' }, { key: 'anche_API', kind: 'switch' },
    { key: 'ore', kind: 'number' }, { key: 'coefficiente', kind: 'number' }, { key: 'fuel_surc', kind: 'number' },
    { key: 'servizio_cliente', kind: 'text' }, { key: 'n_listini', kind: 'number' }, { key: 'variante_id_servizio', kind: 'number' },
  ],
  limits: ['peso_min', 'peso_max'].map((key) => ({ key, kind: 'number' as const })),
  goods: fieldsOfGroup('goods').map((f) => ({ key: f.key, kind: 'tri' as const })),
  suppl: [{ key: 'suppl_auto', kind: 'text' }],
};

export const COLUMN_GROUP_IDS = Object.keys(COLUMN_GROUPS) as ColumnGroupId[];
