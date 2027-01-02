export type PickupState = "none" | "requested" | "confirmed" | "failed";

/**
 * Estado de la recogida a partir de `presa_stato` (N sin enviar, W esperando, F fallida, C confirmada,
 * E bultos recogidos, T fija del transportista) y `presa_numero`. Un número escrito a mano (courier sin
 * integración) cuenta como confirmada.
 */
export function pickupState(stato: unknown, numero: unknown): PickupState {
  const code = String(stato ?? "").trim();
  if (code === "F") return "failed";
  if (["C", "E", "T"].includes(code) || String(numero ?? "").trim() !== "") return "confirmed";
  return code === "W" ? "requested" : "none";
}
