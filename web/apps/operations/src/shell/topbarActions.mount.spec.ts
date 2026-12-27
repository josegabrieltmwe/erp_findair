import { afterEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { createI18n } from "vue-i18n";
import { createVuetify } from "vuetify";
import * as components from "vuetify/components";
import PlatformOnlineUsers from "@shared/platform/PlatformOnlineUsers.vue";
import es from "@/locales/es.json";

const i18n = createI18n({ legacy: false, locale: "es", messages: { es: es as never } });
const render = () => mount(PlatformOnlineUsers, { global: { plugins: [i18n, createVuetify({ components })] } });
const reply = (data: unknown) =>
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: () => Promise.resolve({ data }) }));

afterEach(() => vi.unstubAllGlobals());

describe("conectados", () => {
  it("separa equipo y clientes y no muestra IP ni navegador", async () => {
    reply({
      enabled: true,
      users: [
        { user_id: 1, user_name: "ana", id_anagrafica: 1, state: "online", instances: [{ last_ip: "10.0.0.1" }] },
        { user_id: 2, user_name: "bob", id_anagrafica: 9069, state: "away" },
      ],
    });
    const w = render();
    await flushPromises();
    await w.find("button").trigger("click");
    expect(w.text()).toContain("Conectados (2)");
    expect(w.findAll(".pon-group").map((g) => g.text())).toEqual(["Equipo TMWE", "Clientes"]);
    expect(w.text()).not.toContain("10.0.0.1");
  });

  it("con la presencia apagada no pinta nada", async () => {
    reply({ enabled: false, users: [] });
    const w = render();
    await flushPromises();
    expect(w.find('[data-testid="online-users"]').exists()).toBe(false);
  });
});
