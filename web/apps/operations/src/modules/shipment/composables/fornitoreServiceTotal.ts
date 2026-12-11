/**
 * Total de un servicio de proveedor (unified_rate_fornitore).
 *
 * El API devuelve `cost` NETO (sin carburante) y `fuel_surcharge` aparte: la facturacion suma
 * `cost + fuel_surcharge` (ver Fornitore_Rate_Coordinator::net_cost). El legado muestra ese
 * total (p. ej. 340,62 + 23,84 = 364,46) y el modal debe mostrar lo mismo.
 */
export function fornitoreServiceTotal(svc: {
  cost?: number | null;
  fuel_surcharge?: number | null;
}): number {
  const cost = Number(svc.cost ?? 0);
  const fuel = Number(svc.fuel_surcharge ?? 0);
  return Math.round((cost + fuel) * 100) / 100;
}
