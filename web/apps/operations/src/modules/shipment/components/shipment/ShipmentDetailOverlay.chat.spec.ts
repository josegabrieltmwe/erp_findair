import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const read = (rel: string): string => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), "utf8");
const overlay = read("./ShipmentDetailOverlay.vue");
const ficha = read("./ficha/ShipmentFicha.vue");
const comm = read("./ficha/ShipmentCommunicationMenu.vue");

describe("ficha de la expedición como modal sobre el listado", () => {
  it("el listado usa un diálogo con la ficha única, no un cajón lateral", () => {
    expect(overlay).toContain("<v-dialog");
    expect(overlay).not.toContain("v-navigation-drawer");
    expect(overlay).toContain('mode="modal"');
  });

  it("al cerrar el modal se cierran también los cajones y sub-modales", () => {
    expect(overlay).toContain("ui.closeAllDrawers()");
    expect(overlay).toContain("ui.closeModal()");
  });

  it("la ficha monta el chat y los cajones, y solo pinta el registro pedido", () => {
    expect(ficha).toContain("<ChatDrawer");
    expect(ficha).toContain("Number(store.shipment?.id) === props.viewId");
  });

  it("el chat se abre desde el menú único de comunicación", () => {
    expect(comm).toContain('data-testid="comm-chat"');
    expect(comm).toContain("ui.openChat()");
  });
});
