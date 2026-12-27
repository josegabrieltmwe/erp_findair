/** Icono del modo de transporte de la oferta del proveedor (aéreo, tren, carretera o paquete). */
const ICONS: Record<string, string> = {
  air: "mdi-airplane",
  rail: "mdi-train",
  road: "mdi-truck-outline",
  parcel: "mdi-package-variant-closed",
};

export function modeIconOf(mode: string | null | undefined): string {
  return ICONS[mode ?? ""] ?? "mdi-help-circle-outline";
}
