/**
 * Siguiente paso recomendado de una expedición courier, a partir de las mismas columnas que usa el
 * ciclo de vida (`useShipmentLifecycle`). Puro: no toca el store ni la red.
 *
 *   check         — sin controlar (controllata = 'N')
 *   generate_awb  — sin AWB del courier
 *   print_label   — con AWB pero aún no entregada al courier (data_corriere vacía)
 *   track         — en tránsito: seguir el tracking
 *   invoice       — entregada y sin factura al cliente
 *   done          — facturada, o una oferta (controllata = 'O'), donde no hay paso que sugerir
 */
export type ShipmentNextStep =
  | "check"
  | "generate_awb"
  | "print_label"
  | "track"
  | "invoice"
  | "done";

export interface NextStepInput {
  controllata?: string | null;
  AWB_forn?: string | null;
  data_corriere?: string | null;
  consegna_stato?: string | null;
  consegna_data?: string | null;
  id_fattura_a?: string | number | null;
}

function empty(v: unknown): boolean {
  if (v == null) return true;
  const s = String(v).trim();
  return s === "" || s === "0" || s.startsWith("0000-00-00");
}

export function nextShipmentStep(
  s: NextStepInput | null | undefined,
): ShipmentNextStep {
  if (!s) return "done";
  if (s.controllata === "O") return "done";
  if (Number(s.id_fattura_a ?? 0) > 0) return "done";
  if (s.controllata === "N") return "check";
  const delivered = s.consegna_stato === "C" || !empty(s.consegna_data);
  if (delivered) return "invoice";
  if (empty(s.AWB_forn)) return "generate_awb";
  if (empty(s.data_corriere)) return "print_label";
  return "track";
}
