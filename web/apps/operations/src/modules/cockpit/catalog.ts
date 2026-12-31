/**
 * Mapa del cockpit: áreas → grupos → colas. Cada cola es una tarjeta (`TodayTile`) para que la tabla,
 * la consulta y las acciones sean las mismas que las colas de «Hoy»; aquí solo se dice dónde va cada
 * una y de dónde sale su número.
 */
import { TODAY_TILES, type TodayRoute, type TodayTile } from "@shared/dashboard/today_catalog";
import type { QueueKind } from "@/modules/home/queue/queue_catalog";
import type { ShipmentBulkActionId } from "@shipment/listing/shipment-work-views";

export type CockpitAreaId = "pickup" | "shipments" | "cargo" | "tracking" | "holds" | "assistance" | "admin";

/** `list`: el total de la propia consulta; `today`: el conteo especial de «Hoy»; `null`: sin número. */
export type CounterSource =
  | { from: "courier" | "cargo" | "indicators"; id: string }
  | { from: "today"; id: string }
  | { from: "list" }
  | null;

export interface CockpitQueue {
  key: string;
  area: CockpitAreaId;
  group: string;
  /** `link`: sin cola embebida, se abre su pantalla. */
  kind: QueueKind | "link";
  tile: TodayTile;
  counter: CounterSource;
  /** Historial o repetida: se ve su número, no se suma al total del grupo ni del área. */
  noSum: boolean;
  /** Acciones por lote de las colas de envíos que «Hoy» no tiene; las demás usan las suyas. */
  actions?: readonly ShipmentBulkActionId[];
  /** Ajustes del cuerpo de la cola cuando difiere de «Hoy». */
  bodyProps?: Readonly<Record<string, unknown>>;
}

interface Opts {
  actions?: readonly ShipmentBulkActionId[];
  bodyProps?: Readonly<Record<string, unknown>>;
  noSum?: boolean;
  counter?: CounterSource;
  scopes?: readonly string[];
}

function queue(
  area: CockpitAreaId,
  group: string,
  key: string,
  kind: CockpitQueue["kind"],
  page: TodayRoute,
  query: Record<string, string>,
  opts: Opts = {},
): CockpitQueue {
  // Si «Hoy» ya tiene la tarjeta, se usa la suya: misma consulta y mismos permisos.
  const today = TODAY_TILES.find((t) => t.key === key);
  const tile: TodayTile = today ?? {
    key,
    group: "express",
    icon: "mdi-tray-full",
    variant: "default",
    source: "catalog",
    scopes: opts.scopes,
    link: { page, query },
  };
  const counter = opts.counter !== undefined ? opts.counter : ({ from: "courier", id: key } as const);
  return { key, area, group, kind, tile, counter, noSum: opts.noSum ?? false, actions: opts.actions, bodyProps: opts.actions ? { actions: opts.actions } : opts.bodyProps };
}

const ship = (area: CockpitAreaId, group: string, key: string, query: Record<string, string> = { type: key }, opts?: Opts) =>
  queue(area, group, key, "shipment", "shipment-list", query, opts);
const cargo = (group: string, key: string, opts: Opts = {}) =>
  queue("cargo", group, key, "cargo", "cargo-list", { type: key }, { counter: { from: "cargo", id: key }, ...opts });
const hold = (group: string, key: string, opts: Opts = {}) =>
  queue("holds", group, key, "giacenze", "giacenze", { indicator: key }, {
    counter: { from: "indicators", id: key }, scopes: ["inventory:read"], ...opts,
  });

const LIST: Opts = { counter: { from: "list" } };

export const COCKPIT_QUEUES: readonly CockpitQueue[] = [
  queue("pickup", "drivers", "prese_daaff", "pickup", "pickup-list", { queue: "to_assign" }, { counter: { from: "today", id: "prese_daaff" } }),
  ship("pickup", "drivers", "preseint"),
  ship("pickup", "carriers", "presefornN"),
  ship("pickup", "carriers", "presefornW"),
  ship("pickup", "carriers", "presefornS"),
  ship("pickup", "carriers", "presefornQ"),
  ship("pickup", "carriers", "presefornF"),
  ship("pickup", "carriers", "presefornX"),

  ship("shipments", "control", "dacontr"),
  ship("shipments", "control", "dactrnote"),
  ship("shipments", "control", "today_new", { type: "spedoggi" }, { counter: { from: "courier", id: "spedoggi" }, noSum: true }),
  ship("shipments", "control", "offert", undefined, { noSum: true }),
  ship("shipments", "control", "badaddr"),
  ship("shipments", "departures", "contrnopart"),
  ship("shipments", "departures", "spedoggi", undefined, { noSum: true, actions: ["depart"] }),
  ship("shipments", "cod", "codcliprnt"),
  ship("shipments", "cod", "codopn1", undefined, LIST),
  ship("shipments", "cod", "codopn2", undefined, LIST),
  ship("shipments", "partners", "deipartn"),
  ship("shipments", "logistics", "logistic"),

  cargo("quotes", "toqt"),
  cargo("quotes", "inqt"),
  cargo("quotes", "clwt", { noSum: true }),
  cargo("quotes", "qtko", { noSum: true }),
  cargo("flights", "toorg"),
  cargo("flights", "nofly"),
  cargo("flights", "vgloc"),
  cargo("travel", "vgvol", { noSum: true }),
  cargo("travel", "vgrem"),

  ship("tracking", "moving", "intransit", { type: "in_transit" }, { noSum: true, actions: ["deliver"] }),
  ship("tracking", "moving", "intransit2", undefined, { noSum: true, actions: ["deliver"] }),
  ship("tracking", "problems", "indelay"),
  ship("tracking", "problems", "nogiacprobl"),
  ship("tracking", "problems", "absent", { consegna_stato: "9" }, LIST),
  ship("tracking", "ended", "resi", { consegna_stato: "5" }, { counter: { from: "today", id: "resi" }, noSum: true }),
  ship("tracking", "ended", "delivered", { consegna_stato: "7" }, { counter: null, noSum: true }),

  hold("todo", "giac_to_notify_client"),
  hold("todo", "awaiting_client_response"),
  hold("todo", "giac_to_instruct_supplier"),
  hold("open", "open_giacenze", { noSum: true }),
  hold("open", "giac_open_over_15_days", { noSum: true }),

  queue("assistance", "cases", "open_cases", "crm", "crm-list", { indicator: "open_cases" }, { counter: { from: "indicators", id: "open_cases" } }),
  queue("assistance", "cases", "overdue_followups", "crm", "crm-list", { indicator: "overdue_followups" }, {
    // El indicador no cuadra con su lista (55 contra 0 en sandbox): se cuenta la lista.
    counter: { from: "list" }, noSum: true,
  }),
  queue("assistance", "cases", "pratiche_lav", "crm", "crm-list", { stato_pratica: "L" }, { counter: { from: "today", id: "pratiche_lav" } }),

  queue("admin", "billing", "to_invoice", "link", "invoicing-list", {}, { counter: null }),
  // La cola lista plazos; la tarjeta de «Hoy» cuenta clientes: aquí se cuentan los plazos.
  queue("admin", "money", "payments_overdue_customers", "payments", "payments", { statop: "SC" }, { ...LIST, bodyProps: { countsRows: true } }),
  queue("admin", "money", "supplier_invoices", "link", "invoicing-list", { tipo: "P" }, { counter: null }),
];

export const COCKPIT_AREAS: readonly CockpitAreaId[] = ["pickup", "shipments", "cargo", "tracking", "holds", "assistance", "admin"];

export const areaGroups = (area: CockpitAreaId): string[] => [
  ...new Set(COCKPIT_QUEUES.filter((q) => q.area === area).map((q) => q.group)),
];

export const cockpitQueue = (key: unknown): CockpitQueue | undefined => COCKPIT_QUEUES.find((q) => q.key === key);

/** Total de lo accionable. `null` (n/d) si no llegó ningún número: nunca un cero inventado. */
export function sumCounts(queues: readonly CockpitQueue[], counts: Record<string, number | null>): number | null {
  const values = queues.filter((q) => !q.noSum).map((q) => counts[q.key]).filter((v): v is number => typeof v === "number");
  return values.length ? values.reduce((a, b) => a + b, 0) : null;
}

/** Igual que las colas de «Hoy»: interruptor de build, solo personal TMWE y sin suplantar. */
export function cockpitEnabled(
  flag: unknown = import.meta.env.VITE_COCKPIT,
  ctx: { isTmwe?: boolean; impersonating?: unknown } | undefined = window.__TMWE_OPERATIONS__,
): boolean {
  return flag === "1" && Boolean(ctx?.isTmwe) && !ctx?.impersonating;
}
