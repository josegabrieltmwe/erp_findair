import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

// ListingDataView no pinta una columna sin su slot `cell.<key>`: saldría vacía sin ningún error.
describe("colas de «Hoy»: columnas", () => {
  it.each(["ShipmentQueue", "CargoQueue", "PickupQueue", "GiacenzeQueue", "CrmQueue", "PaymentsQueue"])("%s pinta todas sus columnas", (name) => {
    const source = readFileSync(fileURLToPath(new URL(`./queue/${name}.vue`, import.meta.url)), "utf8");
    const keys = [...source.matchAll(/\bkey: "([a-z_]+)"/g)].map((m) => m[1]);
    expect(keys.length).toBeGreaterThan(3);
    for (const key of keys) expect(source, key).toContain(`#[\`cell.${key}\`]`);
  });
});
