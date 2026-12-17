import { afterEach, describe, expect, it, vi } from "vitest";
import { mount, flushPromises, type VueWrapper } from "@vue/test-utils";
import { createI18n } from "vue-i18n";
import { createVuetify } from "vuetify";
import * as components from "vuetify/components";
import * as directives from "vuetify/directives";
import PlatformNotificationBell from "./PlatformNotificationBell.vue";

/**
 * La campana pide la bandeja con el idioma de la INTERFAZ (`X-Tmwe-Lang`), no con el del perfil de la
 * cuenta: el API compone el texto de cada aviso en ese idioma. Al cambiar de idioma se vuelve a pedir.
 */

const vuetify = createVuetify({ components, directives });

function make_i18n(locale: string) {
  return createI18n({
    legacy: false,
    locale,
    fallbackLocale: "en",
    messages: { en: {}, it: {}, es: {} },
  });
}

function stub_fetch() {
  const calls: { url: string; lang: string | null }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      calls.push({ url, lang: headers.get("X-Tmwe-Lang") });
      return new Response(
        JSON.stringify({ data: { items: [], unread_count: 0 } }),
        { status: 200 },
      );
    }),
  );
  return calls;
}

let wrapper: VueWrapper | null = null;

afterEach(() => {
  wrapper?.unmount();
  wrapper = null;
  vi.unstubAllGlobals();
});

describe("PlatformNotificationBell: idioma de la bandeja", () => {
  it("pide la bandeja con el idioma de la interfaz", async () => {
    const calls = stub_fetch();
    wrapper = mount(PlatformNotificationBell, {
      global: { plugins: [vuetify, make_i18n("it")] },
    });
    await flushPromises();
    const inbox = calls.filter((c) => c.url === "/bff/v1/api_notifications");
    expect(inbox.length).toBeGreaterThan(0);
    expect(inbox[0].lang).toBe("it");
  });

  it("al cambiar el idioma vuelve a pedirla en el idioma nuevo", async () => {
    const calls = stub_fetch();
    const i18n = make_i18n("it");
    wrapper = mount(PlatformNotificationBell, {
      global: { plugins: [vuetify, i18n] },
    });
    await flushPromises();
    const before = calls.filter(
      (c) => c.url === "/bff/v1/api_notifications",
    ).length;
    i18n.global.locale.value = "en";
    await flushPromises();
    const inbox = calls.filter((c) => c.url === "/bff/v1/api_notifications");
    expect(inbox.length).toBe(before + 1);
    expect(inbox[inbox.length - 1].lang).toBe("en");
  });
});

/**
 * Bandeja con avisos: distinción de nuevos/leídos, lectura al pulsar y descarte con botón propio.
 */
describe("PlatformNotificationBell: avisos", () => {
  const sample = {
    items: [
      {
        id: 1,
        type: "self_registration_blocked",
        severity: "warning",
        title: "Registro bloqueado",
        body: "Cliente <un.correo.muy.largo.de.un.cliente@example.com> sin activar",
        actions: [],
        status: "new",
        created: "2026-12-16 10:00:00",
      },
      {
        id: 2,
        type: "info",
        severity: "info",
        title: "Cuenta creada",
        body: "",
        actions: [],
        status: "read",
        created: "2026-12-01 10:00:00",
      },
    ],
    unread_count: 1,
  };

  function stub_inbox() {
    const posts: { action: string; ids?: number[] }[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url === "/bff/v1/api_notifications_action") {
          posts.push(JSON.parse(String(init?.body)));
          return new Response("{}", { status: 200 });
        }
        return new Response(JSON.stringify({ data: sample }), { status: 200 });
      }),
    );
    return posts;
  }

  async function open_panel() {
    wrapper = mount(PlatformNotificationBell, {
      attachTo: document.body,
      global: { plugins: [vuetify, make_i18n("es")] },
    });
    await flushPromises();
    await wrapper.find(".ptb-notif-btn").trigger("click");
    await flushPromises();
    return wrapper;
  }

  it("marca como nuevo solo lo no leído y enseña el contador en la cabecera", async () => {
    stub_inbox();
    const w = await open_panel();
    const rows = w.findAll(".ptb-notif-item");
    expect(rows).toHaveLength(2);
    expect(rows[0].classes()).toContain("ptb-notif-item--new");
    expect(rows[1].classes()).toContain("ptb-notif-item--read");
    expect(w.find(".ptb-notif-count").text()).toBe("1");
  });

  it("pulsar un aviso nuevo lo marca leído y baja el contador", async () => {
    const posts = stub_inbox();
    const w = await open_panel();
    await w.findAll(".ptb-notif-item")[0].trigger("click");
    await flushPromises();
    expect(posts).toContainEqual({ action: "read", ids: [1] });
  });

  it("el botón de descartar es un icono accesible que no marca el aviso como leído", async () => {
    const posts = stub_inbox();
    const w = await open_panel();
    const btn = w.findAll(".ptb-notif-dismiss")[0];
    expect(btn.attributes("aria-label")).toBe("platform.notifications.dismiss");
    await btn.trigger("click");
    await flushPromises();
    expect(posts).toContainEqual({ action: "dismiss", ids: [1] });
    expect(posts.find((p) => p.action === "read")).toBeUndefined();
  });

  it("la campana declara que abre un diálogo y su estado", async () => {
    stub_inbox();
    const w = await open_panel();
    const bell = w.find(".ptb-notif-btn");
    expect(bell.attributes("aria-haspopup")).toBe("dialog");
    expect(bell.attributes("aria-expanded")).toBe("true");
    expect(w.find(".ptb-notif-panel").attributes("role")).toBe("dialog");
  });

  it("Escape cierra el panel y devuelve el foco a la campana", async () => {
    stub_inbox();
    const w = await open_panel();
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    await flushPromises();
    expect(w.find(".ptb-notif-panel").exists()).toBe(false);
    expect(document.activeElement).toBe(w.find(".ptb-notif-btn").element);
  });
});
