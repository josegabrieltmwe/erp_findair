/**
 * Filtros de «Servicios y tarifas» de la ficha de anagrafica.
 *
 * Todo se filtra en el navegador: la pantalla ya recibe el catálogo completo.
 * Aquí vive la lógica pura (filtrar, leer y escribir la dirección de la página);
 * el componente solo pinta.
 */
import { stripTags } from '../../utils/text';
import type { ServiceConfigRow } from './serviceConfig.service';

export type StatusFilter = 'all' | 'active' | 'blocked';

export interface ServiceFilters {
  search: string;
  status: StatusFilter;
  countries: string[];
  types: string[];
  levels: number[];
  priorities: string[];
  imp: 'S' | 'N' | null;
  lp: 'L' | 'P' | null;
  listini: string[];
  /** Ids de transportista: vale cualquier servicio que PUEDA ir con alguno. */
  carriers: number[];
  origin: 'own' | 'inherited' | null;
  broken: boolean;
  fuelMin: number | null;
  fuelMax: number | null;
  coefMin: number | null;
  coefMax: number | null;
}

export function emptyFilters(): ServiceFilters {
  return {
    search: '', status: 'all', countries: [], types: [], levels: [], priorities: [],
    imp: null, lp: null, listini: [], carriers: [], origin: null, broken: false,
    fuelMin: null, fuelMax: null, coefMin: null, coefMax: null,
  };
}

const BASE_PREFIX = 'base:';

/**
 * Clave del listino que se ve en la fila. '' en las filas por margen (P): el
 * listino guardado no se aplica. `base` / `base:<nombre>` cuando no hay uno
 * explícito.
 */
export function listinoKey(row: ServiceConfigRow): string {
  if (row.tipo === 'P') return '';
  if (Number(row.id_listino_nome) > 0) return stripTags(row.listino_nome) || `#${row.id_listino_nome}`;
  const base = stripTags(row.base_listino_nome ?? '');
  return base ? `${BASE_PREFIX}${base}` : 'base';
}

/** Texto de una clave de `listinoKey`; `baseLabel` es «Tarifa base» traducido. */
export function listinoKeyLabel(key: string, baseLabel: string): string {
  if (key === 'base') return baseLabel;
  return key.startsWith(BASE_PREFIX) ? `${baseLabel} (${key.slice(BASE_PREFIX.length)})` : key;
}

function haystack(row: ServiceConfigRow): string {
  return [
    `${row.servizio_paese ?? ''}-${row.servizio_tipo ?? ''}`,
    stripTags(row.servizio_descr ?? ''),
    stripTags(row.servizio_nome ?? ''),
    stripTags(row.listino_nome ?? ''),
  ].join(' ').toLowerCase();
}

/** Todas las palabras deben aparecer; `-palabra` excluye. El id exacto del servicio también vale. */
export function matchesSearch(row: ServiceConfigRow, search: string): boolean {
  const terms = search.toLowerCase().split(/\s+/).filter((w) => w && w !== '-');
  if (!terms.length) return true;
  const hay = haystack(row);
  const id = String(row.id_servizio);
  return terms.every((term) =>
    term.startsWith('-') ? !hay.includes(term.slice(1)) : hay.includes(term) || id === term,
  );
}

function inRange(value: unknown, min: number | null, max: number | null): boolean {
  if (min === null && max === null) return true;
  const n = Number(value);
  if (value === null || value === undefined || !Number.isFinite(n)) return false;
  return (min === null || n >= min) && (max === null || n <= max);
}

export function matchesFilters(row: ServiceConfigRow, f: ServiceFilters): boolean {
  if (f.status !== 'all' && Boolean(row.blocked) !== (f.status === 'blocked')) return false;
  if (f.countries.length && !f.countries.includes(row.servizio_paese ?? '')) return false;
  if (f.types.length && !f.types.includes(row.servizio_tipo ?? '')) return false;
  if (f.levels.length && !f.levels.includes(Number(row.servizio_livello))) return false;
  if (f.priorities.length && !f.priorities.includes(row.servizio_prioritario ?? '')) return false;
  if (f.imp && row.servizio_import !== f.imp) return false;
  if (f.lp && (row.tipo || 'L') !== f.lp) return false;
  if (f.listini.length && !f.listini.includes(listinoKey(row))) return false;
  // Sin el dato (quien no es TMWE) el filtro no aplica: un enlace con `f_ca` no vacía la tabla.
  if (f.carriers.length && row.carriers && !row.carriers.some((c) => f.carriers.includes(c.id))) return false;
  if (f.origin && (row.has_row === false ? 'inherited' : 'own') !== f.origin) return false;
  if (f.broken && row.listino_health !== 'archived' && row.listino_health !== 'missing') return false;
  if (!inRange(row.fuel_efectivo, f.fuelMin, f.fuelMax)) return false;
  if (!inRange(row.coefficiente, f.coefMin, f.coefMax)) return false;
  return matchesSearch(row, f.search);
}

export function filterRows(rows: ServiceConfigRow[], f: ServiceFilters): ServiceConfigRow[] {
  return rows.filter((r) => matchesFilters(r, f));
}

/** Cifras del selector Todos/Activos/Bloqueados: con el resto de filtros aplicados. */
export function statusCounts(rows: ServiceConfigRow[], f: ServiceFilters): Record<StatusFilter, number> {
  const base = filterRows(rows, { ...f, status: 'all' });
  const blocked = base.filter((r) => r.blocked).length;
  return { all: base.length, active: base.length - blocked, blocked };
}

// ── Dirección de la página ────────────────────────────────────────────────

/** Parámetro de la URL de cada filtro. El prefijo `f_` evita chocar con otros de la ficha. */
const PARAMS: Record<keyof ServiceFilters, string> = {
  search: 'f_q', status: 'f_st', countries: 'f_pa', types: 'f_ty', levels: 'f_lv',
  priorities: 'f_pr', imp: 'f_imp', lp: 'f_lp', listini: 'f_ls', carriers: 'f_ca', origin: 'f_or',
  broken: 'f_br', fuelMin: 'f_fmin', fuelMax: 'f_fmax', coefMin: 'f_cmin', coefMax: 'f_cmax',
};

export type FilterQuery = Record<string, string | string[]>;

/** Solo los filtros que se apartan del valor inicial. */
export function toQuery(f: ServiceFilters): FilterQuery {
  const out: FilterQuery = {};
  const empty = emptyFilters();
  for (const key of Object.keys(PARAMS) as (keyof ServiceFilters)[]) {
    const v = f[key];
    if (v === null || v === empty[key]) continue;
    if (Array.isArray(v)) {
      if (v.length) out[PARAMS[key]] = v.map(String);
    } else {
      out[PARAMS[key]] = v === true ? '1' : String(v);
    }
  }
  return out;
}

/** La URL la puede escribir cualquiera: lo que no sea válido se ignora. */
export function fromQuery(query: Record<string, unknown> | undefined): ServiceFilters {
  const f = emptyFilters();
  if (!query) return f;
  const list = (key: keyof ServiceFilters): string[] => {
    const raw = query[PARAMS[key]];
    return (Array.isArray(raw) ? raw : [raw]).filter((v): v is string => typeof v === 'string' && v !== '');
  };
  const one = (key: keyof ServiceFilters): string => list(key)[0] ?? '';
  const oneOf = <T extends string>(key: keyof ServiceFilters, allowed: readonly T[]): T | null =>
    allowed.find((a) => a === one(key)) ?? null;
  const num = (key: keyof ServiceFilters): number | null => {
    const raw = one(key).trim();
    const n = Number(raw);
    return raw !== '' && Number.isFinite(n) ? n : null;
  };

  f.search = one('search').slice(0, 200);
  f.status = oneOf('status', ['active', 'blocked'] as const) ?? 'all';
  f.countries = list('countries').filter((v) => /^[A-Z]{2}$/.test(v));
  f.types = list('types').filter((v) => /^[A-Z]{3}$/.test(v));
  f.levels = list('levels').map(Number).filter((n) => Number.isInteger(n) && n >= -1 && n <= 10);
  f.priorities = list('priorities').filter((v) => /^[SNEC]$/.test(v));
  f.imp = oneOf('imp', ['S', 'N'] as const);
  f.lp = oneOf('lp', ['L', 'P'] as const);
  f.listini = list('listini').map((v) => v.slice(0, 200));
  f.carriers = list('carriers').map(Number).filter((n) => Number.isInteger(n) && n > 0);
  f.origin = oneOf('origin', ['own', 'inherited'] as const);
  f.broken = one('broken') === '1';
  f.fuelMin = num('fuelMin');
  f.fuelMax = num('fuelMax');
  f.coefMin = num('coefMin');
  f.coefMax = num('coefMax');
  return f;
}

/** Los parámetros de la URL que no son de estos filtros. */
export function otherParams<T>(query: Record<string, T>): Record<string, T> {
  const own = new Set(Object.values(PARAMS));
  return Object.fromEntries(Object.entries(query).filter(([k]) => !own.has(k)));
}
