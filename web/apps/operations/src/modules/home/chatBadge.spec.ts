import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));
const LOCALES = ["de", "en", "es", "it", "nl"];

describe("barra superior: chat y CRM en dos iconos", () => {
  const src = readFileSync(here("../../../../../packages/platform/platform/PlatformChatBadge.vue"), "utf8");

  it("el chat de expedición y el CRM tienen iconos distintos y contadores separados", () => {
    expect(src).toContain("mdi-chat-outline");
    expect(src).toContain("mdi-message-text-outline");
    expect(src).toContain('data-testid="chat-badge-dot"');
    expect(src).toContain('data-testid="crm-badge-dot"');
  });

  it("el contador sobresale de la esquina y no tapa el icono", () => {
    expect(src).toMatch(/right:\s*-\d+px/);
  });

  it("la home ya no monta el panel de chats", () => {
    const page = readFileSync(here("./pages/HomeIndicatorsPage.vue"), "utf8");
    expect(page).not.toContain("HomeChatPanel");
  });

  it("los títulos del icono CRM están en los 5 idiomas", () => {
    for (const l of LOCALES) {
      const c = JSON.parse(readFileSync(here(`../../locales/${l}.json`), "utf8")).platform.chat;
      expect(c.crm_none, l).toBeTruthy();
      expect(c.crm_count, l).toContain("{count}");
    }
  });
});
