/**
 * Qué tarjetas de «Hoy» se pueden trabajar sin salir de la home y con qué acciones.
 * La consulta es la MISMA que la del listado al que lleva la tarjeta, así el número y las filas cuadran.
 */
import {
  TODAY_TILES,
  type TodayTile,
} from "@shared/dashboard/today_catalog";
import { ownScopeQuery } from "@shared/dashboard/ownScope";
import {
  shipmentBulkActionsFor,
  type ShipmentBulkActionId,
} from "@shipment/listing/shipment-work-views";

export type QueueKind = "shipment" | "cargo" | "pickup" | "giacenze" | "crm" | "payments";

interface ShipmentQueueDef {
  kind: "shipment";
  /** Subconjunto de las acciones del listado: en la home no se borra ni se cargan suplementos. */
  actions: readonly ShipmentBulkActionId[];
}

export type QueueDef = ShipmentQueueDef | { kind: Exclude<QueueKind, "shipment"> };

const shipment = (...actions: ShipmentBulkActionId[]): ShipmentQueueDef => ({
  kind: "shipment",
  actions,
});

export const HOME_QUEUES: Readonly<Record<string, QueueDef>> = {
  dacontr: shipment("control"),
  dactrnote: shipment("control"),
  badaddr: shipment(),
  contrnopart: shipment("depart"),
  resi: shipment(),
  preseint: shipment("control"),
  presefornN: shipment("create_prese", "pickup_send", "pickup_confirm", "pickup_failed", "send_label_email"),
  presefornS: shipment("send_label_email", "send_ldv_mittente"),
  presefornF: shipment("pickup_reset", "pickup_send", "pickup_confirm"),
  presefornX: shipment("pickup_reset", "pickup_send", "pickup_confirm"),
  chat_express: shipment(),
  toqt: { kind: "cargo" },
  toorg: { kind: "cargo" },
  chat_cargo: { kind: "cargo" },
  open_cases: { kind: "crm" },
  pratiche_lav: { kind: "crm" },
  payments_overdue_customers: { kind: "payments" },
  prese_daaff: { kind: "pickup" },
  giac_to_notify_client: { kind: "giacenze" },
  giac_to_instruct_supplier: { kind: "giacenze" },
  giac_open_over_15_days: { kind: "giacenze" },
};

export function queueTile(key: unknown): TodayTile | undefined {
  if (typeof key !== "string" || !Object.hasOwn(HOME_QUEUES, key)) return undefined;
  return TODAY_TILES.find((tile) => tile.key === key);
}

/** Query con la que la tarjeta abre su listado (y con la que se pide la cola). */
export function tileQuery(tile: TodayTile): Record<string, string> {
  const counted = tile.source === "catalog" || tile.key === "resi";
  const query = counted
    ? ownScopeQuery(tile.link.page, tile.link.query)
    : { ...tile.link.query };
  if (tile.source === "catalog") query.kpi = tile.key;
  return query;
}

/** Acciones de la cola: las del listado para ese tipo, limitadas a las que la home admite. */
export function queueActions(tile: TodayTile, allowed?: readonly ShipmentBulkActionId[]): ShipmentBulkActionId[] {
  const def = HOME_QUEUES[tile.key];
  const offered = allowed ?? (def?.kind === "shipment" ? def.actions : []);
  return shipmentBulkActionsFor(tile.link.query.type ?? "all").filter((a) =>
    offered.includes(a),
  );
}

/**
 * Activación: apagado salvo que el build lleve `VITE_HOME_QUEUES=1`, y de momento solo personal TMWE
 * que no esté suplantando a un partner.
 */
export function homeQueuesEnabled(
  flag: unknown = import.meta.env.VITE_HOME_QUEUES,
  ctx: { isTmwe?: boolean; impersonating?: unknown } | undefined = window.__TMWE_OPERATIONS__,
): boolean {
  return flag === "1" && Boolean(ctx?.isTmwe) && !ctx?.impersonating;
}
