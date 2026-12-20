/**
 * Informacion de una tarifa que el listado y el detalle deben mostrar:
 * tipo (published / real time / KLM), avion, mercancia (DGR) y aviso de tarifa
 * especial cara.
 *
 * Todo sale de campos que el motor YA manda; aqui solo se interpreta. Nunca se
 * inventa un dato: si el avion no viene, `hasData` es false y la UI dice
 * "sin dato de avion".
 *
 *   published  -> `flight_info.plane` ("747F", "FREIGHTER,WB"…) casi siempre vacio
 *   realtime   -> `vehicles` (codigos de equipo IATA: "359", "RFS"…)
 *   klm        -> `segments[].aircraft_type` y `segments[].service_type`
 */
import type { NormalizedRate } from "@cargo/services/flight_search.service";

/* ------------------------------------------------------------------ tipo */

export type RateTypeKey =
  | "published"
  | "realtime"
  | "klm_rates"
  | "klm_quote"
  | "express";

export interface RateTypeInfo {
  key: RateTypeKey;
  /** Clave i18n del rotulo completo ("Publicada", "Tiempo real"…). */
  labelKey: string;
  /** Texto corto del chip, en mayusculas, sin traducir (marca/sigla). */
  chip: string;
  icon: string;
  color: string;
  /** Clase CSS de la banda lateral de la fila. */
  bandClass: string;
}

const RATE_TYPES: Record<RateTypeKey, RateTypeInfo> = {
  published: {
    key: "published",
    labelKey: "cargo.flight.type_published",
    chip: "PUBLISHED",
    icon: "mdi-book-open-variant",
    color: "primary",
    bandClass: "fs-band-published",
  },
  realtime: {
    key: "realtime",
    labelKey: "cargo.flight.type_realtime",
    chip: "REAL TIME",
    icon: "mdi-lightning-bolt",
    color: "success",
    bandClass: "fs-band-realtime",
  },
  klm_rates: {
    key: "klm_rates",
    labelKey: "cargo.flight.type_klm_rates",
    chip: "KLM/AF RATE",
    icon: "mdi-book-open-variant",
    color: "indigo",
    bandClass: "fs-band-klm-rates",
  },
  klm_quote: {
    key: "klm_quote",
    labelKey: "cargo.flight.type_klm_quote",
    chip: "KLM/AF QUOTE",
    icon: "mdi-lightning-bolt",
    color: "deep-purple",
    bandClass: "fs-band-klm-quote",
  },
  express: {
    key: "express",
    labelKey: "cargo.flight.type_express",
    chip: "EXPRESS",
    icon: "mdi-truck-fast",
    color: "warning",
    bandClass: "fs-band-express",
  },
};

export function rateTypeOf(source: string): RateTypeInfo {
  switch (source) {
    case "realtime":
      return RATE_TYPES.realtime;
    case "klm":
      return RATE_TYPES.klm_rates;
    case "klm_quote":
      return RATE_TYPES.klm_quote;
    case "express":
      return RATE_TYPES.express;
    default:
      return RATE_TYPES.published;
  }
}

/* ----------------------------------------------------------------- avion */

export type AircraftKind =
  | "freighter"
  | "widebody"
  | "narrowbody"
  | "truck"
  | "unknown";

export interface AircraftItem {
  /** Codigo tal como llega ("359", "747F", "RFS"). */
  code: string;
  /** Nombre legible si se conoce el codigo; si no, el propio codigo. */
  label: string;
  kind: AircraftKind;
}

export interface AircraftInfo {
  items: AircraftItem[];
  /** Hay al menos un dato de avion o camion. */
  hasData: boolean;
  /** Algun tramo es carguero. */
  freighter: boolean;
}

/** Codigos de equipo IATA conocidos. Solo los que se pueden afirmar. */
const EQUIPMENT: Record<string, { label: string; kind: AircraftKind }> = {
  "319": { label: "Airbus A319", kind: "narrowbody" },
  "320": { label: "Airbus A320", kind: "narrowbody" },
  "321": { label: "Airbus A321", kind: "narrowbody" },
  "332": { label: "Airbus A330-200", kind: "widebody" },
  "333": { label: "Airbus A330-300", kind: "widebody" },
  "351": { label: "Airbus A350-1000", kind: "widebody" },
  "359": { label: "Airbus A350-900", kind: "widebody" },
  "388": { label: "Airbus A380-800", kind: "widebody" },
  "738": { label: "Boeing 737-800", kind: "narrowbody" },
  "744": { label: "Boeing 747-400", kind: "widebody" },
  "748": { label: "Boeing 747-8", kind: "widebody" },
  "74F": { label: "Boeing 747-400F", kind: "freighter" },
  "747F": { label: "Boeing 747F", kind: "freighter" },
  "763": { label: "Boeing 767-300", kind: "widebody" },
  "772": { label: "Boeing 777-200", kind: "widebody" },
  "77L": { label: "Boeing 777-200LR", kind: "widebody" },
  "77W": { label: "Boeing 777-300ER", kind: "widebody" },
  "77F": { label: "Boeing 777F", kind: "freighter" },
  "788": { label: "Boeing 787-8", kind: "widebody" },
  "789": { label: "Boeing 787-9", kind: "widebody" },
  "78X": { label: "Boeing 787-10", kind: "widebody" },
  // Tipos de fuselaje que manda el catalogo publicado.
  FREIGHTER: { label: "Freighter", kind: "freighter" },
  WB: { label: "Wide-body", kind: "widebody" },
  NB: { label: "Narrow-body", kind: "narrowbody" },
  // Camion de enlace (road feeder service).
  RFS: { label: "Road feeder", kind: "truck" },
  RFC: { label: "Road feeder", kind: "truck" },
  TRUCK: { label: "Road feeder", kind: "truck" },
};

function pushAircraft(out: AircraftItem[], raw: unknown): void {
  const tokens = String(raw ?? "")
    .split(/[,\s/]+/)
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);
  for (const code of tokens) {
    if (out.some((i) => i.code === code)) continue;
    const known = EQUIPMENT[code];
    out.push({
      code,
      label: known?.label ?? code,
      kind: known?.kind ?? "unknown",
    });
  }
}

export function aircraftOf(r: NormalizedRate): AircraftInfo {
  const items: AircraftItem[] = [];
  const flightInfo = (r as { flight_info?: { plane?: unknown } }).flight_info;
  pushAircraft(items, flightInfo?.plane);
  for (const v of r.vehicles ?? []) pushAircraft(items, v);
  for (const s of r.segments ?? []) {
    pushAircraft(items, (s as { aircraft_type?: unknown }).aircraft_type);
  }
  return {
    items,
    hasData: items.length > 0,
    freighter: items.some((i) => i.kind === "freighter"),
  };
}

export function aircraftIcon(kind: AircraftKind): string {
  switch (kind) {
    case "freighter":
      return "mdi-airplane-takeoff";
    case "truck":
      return "mdi-truck";
    case "unknown":
      return "mdi-airplane";
    default:
      return "mdi-airplane";
  }
}

/* ------------------------------------------------------------ mercancia */

export type GoodsGroup =
  | "general"
  | "dgr"
  | "radioactive"
  | "battery"
  | "perishable"
  | "pharma"
  | "valuable"
  | "live"
  | "special";

export interface GoodsInfo {
  /** Codigo IATA de servicio ("GEN", "PAX", "RRY"…); "" si la fuente no lo da. */
  code: string;
  group: GoodsGroup;
  /** Mercancia peligrosa (DGR en cualquiera de sus formas). */
  isDgr: boolean;
  /** Clave i18n del rotulo del grupo. */
  labelKey: string;
  icon: string;
  color: string;
}

const GROUP_BY_CODE: Record<string, GoodsGroup> = {
  GEN: "general",
  GCR: "general",
  EXP: "general",
  CUR: "general",
  DGR: "dgr",
  CAO: "dgr",
  PAX: "dgr",
  RXS: "dgr",
  RMD: "dgr",
  REQ: "dgr",
  RRY: "radioactive",
  ELI: "battery",
  ELM: "battery",
  PER: "perishable",
  PES: "perishable",
  PEF: "perishable",
  PEP: "perishable",
  PEM: "perishable",
  COL: "perishable",
  FRI: "perishable",
  CRT: "perishable",
  ERT: "perishable",
  PIL: "pharma",
  VAL: "valuable",
  AVI: "live",
};

const GROUP_INFO: Record<
  GoodsGroup,
  { labelKey: string; icon: string; color: string }
> = {
  general: {
    labelKey: "cargo.flight.goods_general",
    icon: "mdi-package-variant-closed",
    color: "default",
  },
  dgr: {
    labelKey: "cargo.flight.goods_dgr",
    icon: "mdi-alert-octagon",
    color: "warning",
  },
  radioactive: {
    labelKey: "cargo.flight.goods_radioactive",
    icon: "mdi-radioactive",
    color: "error",
  },
  battery: {
    labelKey: "cargo.flight.goods_battery",
    icon: "mdi-battery-alert",
    color: "warning",
  },
  perishable: {
    labelKey: "cargo.flight.goods_perishable",
    icon: "mdi-snowflake",
    color: "info",
  },
  pharma: {
    labelKey: "cargo.flight.goods_pharma",
    icon: "mdi-pill",
    color: "info",
  },
  valuable: {
    labelKey: "cargo.flight.goods_valuable",
    icon: "mdi-diamond-stone",
    color: "secondary",
  },
  live: {
    labelKey: "cargo.flight.goods_live",
    icon: "mdi-paw",
    color: "secondary",
  },
  special: {
    labelKey: "cargo.flight.goods_special",
    icon: "mdi-star-circle",
    color: "secondary",
  },
};

/** DGR en cualquiera de sus formas: peligrosa, radiactiva o baterias. */
const DGR_GROUPS = new Set<GoodsGroup>(["dgr", "radioactive", "battery"]);

export function goodsOf(r: NormalizedRate): GoodsInfo {
  const service = (r as { service?: { code?: unknown } }).service;
  const code = String(service?.code ?? r.service_code ?? "")
    .trim()
    .toUpperCase();
  const group: GoodsGroup = !code
    ? "general"
    : (GROUP_BY_CODE[code] ?? "special");
  const info = GROUP_INFO[group];
  return {
    code,
    group,
    isDgr: DGR_GROUPS.has(group),
    ...info,
  };
}

/* ------------------------------------------------- tarifa especial cara */

/** Precio por kg a partir del cual una tarifa en tramo base se marca. */
export const EXPENSIVE_PER_KG = 10;
/** Por debajo de este peso el tramo base es lo normal. */
export const EXPENSIVE_MIN_WEIGHT = 1000;

export interface ExpensiveFlag {
  perKg: number;
  /** Etiqueta del tramo aplicado ("Base (0 Kg)"). */
  breakpointLabel: string;
}

/**
 * Tarifa publicada que cobra el tramo BASE (sin descuento de volumen) en una
 * carga pesada y a un precio por kg muy alto. Es lo que explica, por ejemplo,
 * las tarifas RRY de Emirates de 29,50 EUR/kg x 8 477 kg (~297 000 EUR).
 * No es un error: es un dato del catalogo que conviene revisar.
 */
export function expensiveBaseTier(r: NormalizedRate): ExpensiveFlag | null {
  if (r.source !== "published") return null;
  const bp = (
    r as {
      pricing?: {
        applied_breakpoint?: { key?: string; label?: string; price?: number };
      };
    }
  ).pricing?.applied_breakpoint;
  if (!bp || String(bp.key ?? "").toUpperCase() !== "N") return null;
  const perKg = Number(bp.price ?? r._rate_per_kg_n ?? 0);
  if (!(perKg >= EXPENSIVE_PER_KG)) return null;
  if (!(r._chargeable_weight_n >= EXPENSIVE_MIN_WEIGHT)) return null;
  return { perKg, breakpointLabel: String(bp.label ?? "") };
}

/* ---------------------------------------------------------------- iconos */

/** Todos los iconos que usa este modulo: el test comprueba que existen. */
export const RATE_INFO_ICONS: readonly string[] = [
  ...Object.values(RATE_TYPES).map((t) => t.icon),
  ...Object.values(GROUP_INFO).map((g) => g.icon),
  "mdi-airplane",
  "mdi-airplane-takeoff",
  "mdi-truck",
  "mdi-alert-circle",
  "mdi-filter-variant",
];
