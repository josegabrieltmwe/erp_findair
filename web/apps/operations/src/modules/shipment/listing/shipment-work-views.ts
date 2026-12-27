import type { ListingWorkView } from "@shared/listing/types";

export const SHIPMENT_WORK_VIEWS = [
  {
    id: "standard",
    labelKey: "listing.work_view.standard",
    columns: [
      "id",
      "cliente",
      "awb",
      "carrier",
      "origin",
      "destination",
      "created",
      "packages",
      "weight",
      "notes",
      "cost",
      "status",
      "actions",
    ],
    bulkActions: ["tracking", "control", "archive"],
  },
  {
    id: "tracking",
    labelKey: "listing.work_view.tracking",
    columns: [
      "id",
      "awb",
      "destination",
      "created",
      "cliente",
      "status",
      "actions",
    ],
    bulkActions: ["tracking", "control", "archive"],
    suggestedBulkAction: "tracking",
  },
  {
    id: "control",
    labelKey: "listing.work_view.control",
    columns: [
      "id",
      "cliente",
      "carrier",
      "origin",
      "destination",
      "packages",
      "weight",
      "notes",
      "cost",
      "status",
      "actions",
    ],
    bulkActions: ["control", "archive"],
    suggestedBulkAction: "control",
  },
  {
    id: "pickup",
    labelKey: "listing.work_view.pickup",
    columns: [
      "id",
      "cliente",
      "carrier",
      "origin",
      "pickup",
      "pickup_note",
      "status",
      "actions",
    ],
    bulkActions: ["tracking", "control", "archive"],
  },
] as const satisfies readonly ListingWorkView[];

export function shipmentDefaultWorkView(listingType: string): string {
  if (listingType === "in_transit") return "tracking";
  return "standard";
}

/**
 * Cola de trabajo con la que se abre el listado para el personal TMWE (equivale al `dacontr` del legado:
 * las expediciones propias aún sin controlar). Debe ser un tipo que `normalisedType` acepte (clave del
 * catálogo KPI de la home); un test lo comprueba.
 */
export const DEFAULT_SHIPMENT_QUEUE = "dacontr";

/**
 * Acciones por lote del listado de expediciones. Mismas acciones que el legado (`BULK_ACTIONS`), pero
 * ejecutadas por el API en una sola petición (`api_shipment_bulk`, `api_cod_reconciliation`).
 */
export type ShipmentBulkActionId =
  | "control"
  | "depart"
  | "transit"
  | "deliver"
  | "archive"
  | "tracking"
  | "pickup_send"
  | "pickup_confirm"
  | "pickup_picked"
  | "pickup_failed"
  | "pickup_reset"
  | "cod_collected"
  | "cod_bank"
  | "cod_annul"
  | "delete"
  | "delete_force"
  | "add_supplement"
  | "send_label_email"
  | "send_ldv_email"
  | "send_ldv_mittente"
  | "create_prese";

const PICKUP_ACTIONS: readonly ShipmentBulkActionId[] = [
  "pickup_send",
  "pickup_confirm",
  "pickup_picked",
  "pickup_failed",
  "pickup_reset",
];
const COD_ACTIONS: readonly ShipmentBulkActionId[] = [
  "cod_collected",
  "cod_bank",
  "cod_annul",
  "control",
];

/** Colas de recogida del fornitore (legado `PK`). `preseint` es de nuestros conductores: abre con «controlar». */
const PICKUP_QUEUES: ReadonlySet<string> = new Set([
  "presefornN",
  "presefornW",
  "presefornF",
  "presefornS",
  "presefornQ",
  "presefornX",
  "pickup_status",
]);
const COD_QUEUES: ReadonlySet<string> = new Set([
  "codcliprnt",
  "codcliprnt2",
  "cod_pending",
]);
/** Listas «pronto a salir» (legado `contrnopart`/`spedoggi`). */
const DEPART_QUEUES: ReadonlySet<string> = new Set(["contrnopart", "spedoggi"]);
/** Listas de envíos ya salidos (legado `OUT`). */
const OUT_QUEUES: ReadonlySet<string> = new Set([
  "in_transit",
  "intransit",
  "intransit2",
  "indelay",
  "deipartn2",
  "nogiacprobl",
]);

/**
 * Acciones disponibles según la cola abierta. La primera es la sugerida (la «por defecto» del cajón en el
 * legado: `bulkOptionsFor`). El API decide qué se aplica de verdad: aquí solo se ofrece lo que tiene sentido
 * en cada cola.
 */
export function shipmentBulkActionsFor(
  type: string,
): readonly ShipmentBulkActionId[] {
  // "delete", "add_supplement", "send_label_email" y "send_ldv_email" se ofrecen en todas las
  // colas; el backend decide fila a fila si procede (facturado, AWB enviado
  // o entregado se omiten con el motivo; sin AWB generado, sin etiqueta que
  // enviar se omite igual).
  const EXTRA: readonly ShipmentBulkActionId[] = [
    "delete",
    "add_supplement",
    "send_label_email",
    "send_ldv_email",
    "send_ldv_mittente",
  ];
  if (type === "offert") return ["archive", ...EXTRA]; // una oferta se confirma desde su ficha, no se «controla» en bloque
  // «Crear presas» (CreaPrese del legado): solo en «Prese fornitore da inviare». Genera la etiqueta del courier y
  // reserva la recogida; el API rechaza lo que no proceda.
  if (type === "presefornN")
    return ["create_prese", ...PICKUP_ACTIONS, "tracking", ...EXTRA];
  if (PICKUP_QUEUES.has(type)) return [...PICKUP_ACTIONS, "tracking", ...EXTRA];
  if (type === "preseint")
    return ["control", ...PICKUP_ACTIONS, "tracking", ...EXTRA];
  if (COD_QUEUES.has(type)) return [...COD_ACTIONS, "tracking", ...EXTRA];
  if (DEPART_QUEUES.has(type))
    return ["depart", "transit", "archive", "tracking", ...EXTRA];
  if (OUT_QUEUES.has(type))
    return ["transit", "deliver", "archive", "tracking", ...EXTRA];
  return ["control", "depart", "archive", "tracking", ...EXTRA]; // IN / resto: ricezione y control
}

/**
 * ¿Esta acción saca el registro de la cola abierta? Solo para el feedback inmediato (quitar la fila sin
 * esperar); la relectura del API es la que manda, así que un falso negativo solo retrasa el feedback.
 */
export function actionLeavesQueue(
  type: string,
  action: ShipmentBulkActionId,
): boolean {
  if (action === "archive") return true;
  if (action === "control") return type === "dacontr" || type === "dactrnote";
  if (action === "depart") return DEPART_QUEUES.has(type);
  if (action === "pickup_send") return type === "presefornN";
  if (action === "pickup_confirm") return type === "presefornW";
  if (action === "pickup_failed")
    return type === "presefornN" || type === "presefornW";
  if (action === "pickup_reset") return type === "presefornF";
  if (action === "delete" || action === "delete_force") return true;
  return false;
}
