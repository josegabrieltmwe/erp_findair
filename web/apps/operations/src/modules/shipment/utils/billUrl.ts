/**
 * Ruta de la SPA para crear la factura de una expedición: abre la facturación en modo «nueva», con el cliente
 * y la expedición ya elegidos (paridad con el legado fattsw3). Es una ruta de la SPA (raíz), no del BFF.
 */
export function shipmentBillUrl(clientId: number, shipmentId: number): string {
  const qs = new URLSearchParams({ new: "1" });
  if (clientId > 0) qs.set("client", String(clientId));
  if (shipmentId > 0) {
    qs.set("shipment", String(shipmentId));
    qs.set("tipo", "express");
  }
  return `/invoicing?${qs.toString()}`;
}
