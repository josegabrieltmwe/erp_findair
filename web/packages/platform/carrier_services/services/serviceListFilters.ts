/**
 * Filtros y grupos de columnas de la lista de servicios (paridad con la lista de `fnt_serv` del legado).
 * Lógica pura, sin Vue, para poder probarla.
 */
import type { CarrierService } from './supplierService.service';
import { COUNTRY_SUPPLEMENT_IDS, fieldsOfGroup, SERVICE_FIELDS, TMWE_FORNITORE_ID } from './serviceFields';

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
  /** Condiciones sobre atributos S/N/A (mercancía, entrega, cargos…): todas deben cumplirse. */
  attrs: AttrFilter[];
  /** Numéricos: vacío = cualquiera, N = 0, S = mayor que 0, o el valor exacto. */
  tempi: string;
  ore: string;
  coefficiente: string;
  fuel_surc: string;
  peso_min: string;
  peso_max: string;
  peso_quale: string;
  /** Listino a km: S, N, SS (multiplica por km), SN (por tramos). */
  km: string;
  /** Con (S) o sin (N) dirección de referencia para los km. */
  kmAddr: string;
  kmFrom: string;
  /** Usa (S) o no (N) dimensiones máximas por bulto / por palé. */
  dimCll: string;
  dimPlt: string;
  /** Suplemento por países: `97` (lo usa) o `97N` (no lo usa). */
  spplPaese: string;
  /** Suplemento automático: `<id>` (lo tiene) o `<id>N` (no lo tiene). */
  spplAuto: string;
  presa: string;
  cons: string;
  includeTmwe: boolean;
}

export interface AttrFilter {
  field: string;
  value: string;
}

/** Atributos filtrables a la vez (el legado los ofrece todos en la misma búsqueda). */
const DEDICATED_SWITCHES = new Set(['utilizza', 'master', 'manuale', 'lst_gest', 'anche_API']);
export const ATTR_FIELDS: { key: string; values: string[] }[] = SERVICE_FIELDS.filter(
  (f) => (f.kind === 'tri' || (f.kind === 'switch' && !DEDICATED_SWITCHES.has(f.key))
    || ['pickup_charge', 'anche_bancali'].includes(f.key)),
).map((f) => ({ key: f.key, values: f.kind === 'tri' ? ['A', 'S', 'N'] : f.kind === 'switch' ? ['S', 'N'] : (f.options ?? []) }));

export function emptyFilters(): ServiceListFilters {
  return {
    search: '', carrier: null, tipo: '', geozona: '', way: '', origin: '', zone_subzone: '', prioritario: '',
    livello: '', master: '', manuale: '', utilizza: '', lst_gest: '', anche_API: '', listini: '', linked: '', family: '',
    attrs: [], tempi: '', ore: '', coefficiente: '', fuel_surc: '', peso_min: '', peso_max: '', peso_quale: '',
    km: '', kmAddr: '', kmFrom: '', dimCll: '', dimPlt: '', spplPaese: '', spplAuto: '', presa: '', cons: '',
    includeTmwe: false,
  };
}

/** Filtros distintos del valor vacío (para el contador y el botón «limpiar»). */
export function activeFilterCount(f: ServiceListFilters): number {
  const base = emptyFilters();
  return (Object.keys(base) as (keyof ServiceListFilters)[]).filter((k) =>
    k === 'attrs' ? f.attrs.some((a) => a.field && a.value) : f[k] !== base[k]).length;
}

const eq = (value: unknown, wanted: string): boolean => wanted === '' || String(value ?? '') === wanted;

/** Como el legado: N = cero, S = mayor que cero, o el valor exacto. */
function numMatch(value: unknown, wanted: string): boolean {
  const w = wanted.trim();
  if (!w) return true;
  const n = Number(value ?? 0);
  if (w.toUpperCase() === 'N') return n === 0;
  if (w.toUpperCase() === 'S') return n > 0;
  const x = Number(w.replace(',', '.'));
  return Number.isFinite(x) && n === x;
}

const DIM_CL = ['max_h_cl', 'max_l1_cl', 'max_l2_cl', 'max_l_circ_cl', 'max_ps1_cl', 'max_ps_all_cl'];
const DIM_PLT = ['max_h_plt', 'max_l1_plt', 'max_l2_plt', 'max_l_circ_plt', 'max_ps1_plt', 'max_ps_all_plt'];
const usesDims = (sv: CarrierService, keys: string[]): boolean => keys.some((k) => Number(sv[k] ?? 0) > 0);

function kmMode(sv: CarrierService): string {
  if (sv.zone_dist_km !== 'S') return 'N';
  return sv.zone_km_moltipl === 'S' ? 'SS' : 'SN';
}

function kmMatch(sv: CarrierService, wanted: string): boolean {
  if (!wanted) return true;
  const m = kmMode(sv);
  return wanted === 'S' ? m !== 'N' : m === wanted;
}

/** `97` → usa el suplemento por países 97; `97N` → no lo usa. */
function spplPaeseMatch(sv: CarrierService, wanted: string): boolean {
  const m = /^(\d+)(N?)$/.exec(wanted);
  if (!m) return true;
  const used = Number(sv[`spp${m[1]}_from`] ?? 0) > 0 || Number(sv[`spp${m[1]}_to`] ?? 0) > 0;
  return m[2] ? !used : used;
}

function spplAutoMatch(sv: CarrierService, wanted: string): boolean {
  const m = /^(\d+)(N?)$/.exec(wanted);
  if (!m) return true;
  const has = String(sv.suppl_auto_ids ?? '').split(',').includes(m[1]);
  return m[2] ? !has : has;
}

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
    for (const a of f.attrs) {
      if (a.field && a.value && String(sv[a.field] ?? '') !== a.value) return false;
    }
    if (!numMatch(sv.tempi, f.tempi) || !numMatch(sv.ore, f.ore) || !numMatch(sv.coefficiente, f.coefficiente)
      || !numMatch(sv.fuel_surc, f.fuel_surc) || !numMatch(sv.peso_min, f.peso_min) || !numMatch(sv.peso_max, f.peso_max)) return false;
    if (!eq(sv.peso_quale, f.peso_quale) || !kmMatch(sv, f.km)) return false;
    const addr = String(sv.zone_km_daqui ?? '');
    if (f.kmAddr === 'S' && !addr) return false;
    if (f.kmAddr === 'N' && addr) return false;
    if (f.kmFrom.trim() && !addr.toLowerCase().includes(f.kmFrom.trim().toLowerCase())) return false;
    if (f.dimCll && usesDims(sv, DIM_CL) !== (f.dimCll === 'S')) return false;
    if (f.dimPlt && usesDims(sv, DIM_PLT) !== (f.dimPlt === 'S')) return false;
    if (!spplPaeseMatch(sv, f.spplPaese) || !spplAutoMatch(sv, f.spplAuto)) return false;
    if (f.presa.trim() && String(sv.id_servizio_presa ?? '') !== f.presa.trim()) return false;
    if (f.cons.trim() && String(sv.id_servizio_cons ?? '') !== f.cons.trim()) return false;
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
    { key: 'km_mode', kind: 'text' },
  ],
  limits: [
    ...['peso_min', 'peso_max'].map((key) => ({ key, kind: 'number' as const })),
    { key: 'dim_cll', kind: 'switch' as const }, { key: 'dim_plt', kind: 'switch' as const },
  ],
  goods: fieldsOfGroup('goods').map((f) => ({ key: f.key, kind: 'tri' as const })),
  suppl: [{ key: 'suppl_auto', kind: 'text' }, { key: 'suppl_paese', kind: 'text' }],
};

export const COLUMN_GROUP_IDS = Object.keys(COLUMN_GROUPS) as ColumnGroupId[];

/** Columnas calculadas (el legado las muestra resumidas): se añaden a cada fila para poder ordenarlas. */
export interface DerivedLabels {
  /** Nombre del suplemento por países (`supplementi.id`). */
  spplName: (id: number) => string;
  /** Etiqueta del modo km (`N`, `S`, `SS`, `SN`). */
  km: Record<string, string>;
}

export function deriveColumns(list: CarrierService[], labels: DerivedLabels): CarrierService[] {
  return list.map((sv) => {
    const parts: string[] = [];
    for (const id of COUNTRY_SUPPLEMENT_IDS) {
      const from = Number(sv[`spp${id}_from`] ?? 0);
      const to = Number(sv[`spp${id}_to`] ?? 0);
      if (from > 0 || to > 0) parts.push(`${labels.spplName(id)} (${from}|${to})`);
    }
    return {
      ...sv,
      suppl_paese: parts.join(', '),
      km_mode: labels.km[kmMode(sv)] ?? '',
      dim_cll: usesDims(sv, DIM_CL) ? 'S' : 'N',
      dim_plt: usesDims(sv, DIM_PLT) ? 'S' : 'N',
    } as CarrierService;
  });
}

/** Opciones del filtro de suplemento automático, sacadas de los propios servicios cargados. */
export function autoSupplementOptions(list: CarrierService[]): { id: string; name: string }[] {
  const seen = new Map<string, string>();
  for (const sv of list) {
    const ids = String(sv.suppl_auto_ids ?? '').split(',').filter(Boolean);
    const names = String(sv.suppl_auto ?? '').split(', ');
    ids.forEach((id, i) => { if (!seen.has(id)) seen.set(id, ids.length === names.length ? names[i] : `#${id}`); });
  }
  return [...seen].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
}
