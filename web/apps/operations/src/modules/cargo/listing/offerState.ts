export interface OfferState {
  key: "to_quote" | "quoting" | "sent" | "viewed" | "accepted" | "rejected";
  color: string;
}

/**
 * Estado de la oferta de un cargo, en una sola etiqueta. La respuesta del cliente (`offerta`: V vista ·
 * A aceptada · R rechazada; N sin respuesta) manda sobre `gestione` (N por examinar · F examinada ·
 * O ofertada al cliente).
 */
export function offerState(offer?: {
  stato?: string;
  gestione?: string;
}): OfferState | null {
  if (!offer) return null;
  if (offer.stato === "A") return { key: "accepted", color: "success" };
  if (offer.stato === "R") return { key: "rejected", color: "error" };
  if (offer.stato === "V") return { key: "viewed", color: "primary" };
  if (offer.gestione === "N") return { key: "to_quote", color: "warning" };
  if (offer.gestione === "F") return { key: "quoting", color: "info" };
  if (offer.gestione === "O") return { key: "sent", color: "info" };
  return null;
}
