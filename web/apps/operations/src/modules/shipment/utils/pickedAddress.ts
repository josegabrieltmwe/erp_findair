import { toOneLine } from "@shared/utils/html";
import type { RubricaRow } from "@shared/anagrafiche/services/rubrica.service";
import type { ShipmentAddress } from "@shipment/services/shipment.types";

/**
 * Elegir en la agenda SUSTITUYE la dirección: solo sobrevive la identidad de la
 * fila. Tampoco los alias legacy (`nome`, `dhl_airport`…), que el guardado usa
 * como respaldo. El aeropuerto vacío lo calcula el API al guardar.
 */
export function pickedShipmentAddress(
  current: ShipmentAddress,
  row: RubricaRow,
): ShipmentAddress {
  return {
    id: current.id,
    tipo: current.tipo,
    name: row.name ?? "",
    address: toOneLine(row.adress ?? row.address),
    cap: row.cap ?? "",
    city: row.city ?? "",
    prov: row.prov ?? "",
    country: row.country ?? "",
    airport: "",
    attention: row.contact_name ?? "",
    tel: row.tel ?? "",
    cell: "",
    email: "",
  };
}
