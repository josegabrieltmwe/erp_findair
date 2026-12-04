import type { CargoAddress } from "@cargo/services/cargo.service";

/**
 * Elegir una dirección en el picker SUSTITUYE la dirección entera: nada de la
 * anterior (aeropuerto, contacto, móvil, email) puede sobrevivir.
 */
export function pickedAddress(
  current: Partial<CargoAddress>,
  picked: Partial<CargoAddress>,
): Partial<CargoAddress> {
  return {
    id: current.id,
    id_paese_iso: "",
    nome: "",
    adress: "",
    cap: "",
    citta: "",
    prov: "",
    dhl_airport: "",
    attenzione: "",
    tel: "",
    cell: "",
    mail: "",
    ...picked,
  };
}
