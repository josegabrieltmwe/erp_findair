import { computed, type ComputedRef } from "vue";
import { storeToRefs } from "pinia";
import { useCargoStore } from "@cargo/stores/cargo.store";

/** Lo de facturación del cargo que comparten la tarjeta Economía y el menú ⋯: si se puede facturar y adónde ir. */
export function useCargoBilling(): {
  canBill: ComputedRef<boolean>;
  billUrl: ComputedRef<string>;
  showPostInvoice: ComputedRef<boolean>;
} {
  const { cargo, id } = storeToRefs(useCargoStore());

  // Post-factura: solo cuando ya hay factura o ya existe un extra/nota posterior (para poder editarlo o borrarlo).
  const showPostInvoice = computed<boolean>(
    () =>
      Number(cargo.value?.id_fattura_a ?? 0) > 0 ||
      Number(cargo.value?.id_fattura_a2 ?? 0) > 0 ||
      Number(cargo.value?.carico_extra ?? 0) > 0 ||
      (cargo.value?.postfatt_txt ?? "") !== "",
  );
  // Facturar este cargo (paridad legacy fattsw3): hasta que esté totalmente facturado.
  const canBill = computed<boolean>(
    () =>
      Number(cargo.value?.id_fattura_a ?? 0) === 0 ||
      Number(cargo.value?.id_fattura_a2 ?? 0) === 0,
  );
  /** Ruta de la SPA (no del BFF): nueva factura con el cliente y este cargo ya elegidos. */
  const billUrl = computed<string>(() => {
    const client = Number(cargo.value?.id_cliente ?? 0);
    const shipId = Number(id.value ?? 0);
    const qs = new URLSearchParams({ new: "1" });
    if (client > 0) qs.set("client", String(client));
    if (shipId > 0) {
      qs.set("shipment", String(shipId));
      qs.set("tipo", "cargo");
    }
    return `/invoicing?${qs.toString()}`;
  });

  return { canBill, billUrl, showPostInvoice };
}
