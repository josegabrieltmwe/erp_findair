import { describe, expect, it } from "vitest";
import { pickedShipmentAddress } from "./pickedAddress";

describe("pickedShipmentAddress", () => {
  it("no conserva aeropuerto, contacto ni alias de la dirección anterior", () => {
    const next = pickedShipmentAddress(
      { id: 3, airport: "MIL", dhl_airport: "MIL", cell: "1", email: "a@b.test", mail: "a@b.test", nome: "vieja", prov: "MI" },
      { id: 9, name: "kripton", adress: "Calle 4<br>Planta 8", address: "", city: "MUNCHEN", country: "DE" },
    );
    expect(next).toMatchObject({ id: 3, name: "kripton", address: "Calle 4 Planta 8", country: "DE" });
    for (const k of ["airport", "cell", "email", "prov", "attention", "tel"] as const) expect(next[k]).toBe("");
    expect(next.dhl_airport).toBeUndefined();
    expect(next.nome).toBeUndefined();
    expect(next.mail).toBeUndefined();
  });
});
