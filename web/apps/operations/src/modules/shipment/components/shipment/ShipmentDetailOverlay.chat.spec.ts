import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const src = readFileSync(fileURLToPath(new URL("./ShipmentDetailOverlay.vue", import.meta.url)), "utf8");

describe("panel lateral de la expedición (listado): chat", () => {
  it("tiene botón de chat que abre el cajón y monta el ChatDrawer", () => {
    expect(src).toContain('data-testid="sdo-chat-btn"');
    expect(src).toContain("ui.openChat()");
    expect(src).toContain("<ChatDrawer />");
  });

  it("al cerrar el panel se cierra también el chat", () => {
    expect(src).toContain("ui.closeAllDrawers()");
  });

  it("el botón espera a que la expedición cargada sea la del panel", () => {
    expect(src).toMatch(/:disabled="[^"]*Number\(store\.shipment\?\.id\) !== viewId"/);
  });
});
