export interface OfferState {
  key: "to_quote" | "quoting" | "quoted" | "sent" | "accepted" | "rejected";
  color: string;
}

/**
 * Estado de la oferta de un cargo, en una sola etiqueta. `stato` (`offerta`: N nueva · V enviada · A aceptada ·
 * R rechazada) manda sobre `gestione` (N por cotizar · F cotizando · O cotizada, esperando al cliente).
 */
export function offerState(offer?: {
  stato?: string;
  gestione?: string;
}): OfferState | null {
  if (!offer) return null;
  if (offer.stato === "A") return { key: "accepted", color: "success" };
  if (offer.stato === "R") return { key: "rejected", color: "error" };
  if (offer.stato === "V") return { key: "sent", color: "info" };
  if (offer.gestione === "N") return { key: "to_quote", color: "warning" };
  if (offer.gestione === "F") return { key: "quoting", color: "info" };
  if (offer.gestione === "O") return { key: "quoted", color: "primary" };
  return null;
}
