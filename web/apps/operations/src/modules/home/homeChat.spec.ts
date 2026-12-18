import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const here = (p: string) => resolve(dirname(fileURLToPath(import.meta.url)), p);
const LOCALES = ["de", "en", "es", "it", "nl"];
const load = (l: string) => JSON.parse(readFileSync(here(`./locales/${l}.json`), "utf8")).home.chat;

describe("panel «Chats sin leer» de la home", () => {
  const KEYS = Object.keys(load("es")).sort();

  it("tiene las mismas claves, no vacías, en los 5 idiomas", () => {
    for (const l of LOCALES) {
      expect(Object.keys(load(l)).sort(), l).toEqual(KEYS);
      for (const k of KEYS) expect(String(load(l)[k]).trim().length, `${l}.${k}`).toBeGreaterThan(0);
    }
  });

  it("el texto «más» conserva el marcador {count} en todos los idiomas", () => {
    for (const l of LOCALES) expect(load(l).more, l).toContain("{count}");
  });

  it("el panel se monta en la home de indicadores y pide la lista al BFF", () => {
    const page = readFileSync(here("./pages/HomeIndicatorsPage.vue"), "utf8");
    expect(page).toContain("<HomeChatPanel />");
    const panel = readFileSync(here("./components/HomeChatPanel.vue"), "utf8");
    expect(panel).toContain("/bff/v1/web_chat_unread_list");
    // Sin chats pendientes el panel sigue a la vista, con el icono gris.
    expect(panel).not.toContain('<section v-if="items.length"');
    expect(panel).toContain("'grey'");
    expect(panel).toContain("chatService.markRead(");
  });
});
