/**
 * Peso real que muestra la tarjeta "Misure" del cargo.
 *
 * `spedizioni_cargo` guarda tres pesos: `peso` (el que suma el flujo moderno
 * desde los bultos), `peso_reale` y `pesor` (tasable). El legado, al meter un
 * bulto, solo escribe `peso_reale` y `pesor` y deja `peso` a 0, así que leer
 * únicamente `peso` mostraba 0 kg en cargos con bultos pesados.
 *
 * Orden: `peso` → `peso_reale` → suma de los bultos. No se usa `pesor`: es el
 * peso tasable (el mayor entre real y volumétrico) y mostrarlo como peso real
 * sería engañoso.
 */
import type { Cargo, CargoPackage } from "@cargo/services/cargo.types";

function positive(v: unknown): number {
  const n = Number(v ?? 0);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export function cargoWeightKg(
  cargo: Pick<Cargo, "peso" | "peso_reale"> | null | undefined,
  packages: ReadonlyArray<Pick<CargoPackage, "peso">> | null | undefined,
): number {
  const declared = positive(cargo?.peso);
  if (declared > 0) return declared;
  const real = positive(cargo?.peso_reale);
  if (real > 0) return real;
  return (packages ?? []).reduce((sum, p) => sum + positive(p.peso), 0);
}
