import { afterEach, describe, expect, it, vi } from 'vitest';
import { mount, flushPromises, type VueWrapper } from '@vue/test-utils';
import { createI18n } from 'vue-i18n';
import { createVuetify } from 'vuetify';
import * as components from 'vuetify/components';
import * as directives from 'vuetify/directives';
import PlatformNotificationBell from './PlatformNotificationBell.vue';

/**
 * La campana pide la bandeja con el idioma de la INTERFAZ (`X-Tmwe-Lang`), no con el del perfil de la
 * cuenta: el API compone el texto de cada aviso en ese idioma. Al cambiar de idioma se vuelve a pedir.
 */

const vuetify = createVuetify({ components, directives });

function make_i18n(locale: string) {
  return createI18n({ legacy: false, locale, fallbackLocale: 'en', messages: { en: {}, it: {}, es: {} } });
}

function stub_fetch() {
  const calls: { url: string; lang: string | null }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      calls.push({ url, lang: headers.get('X-Tmwe-Lang') });
      return new Response(JSON.stringify({ data: { items: [], unread_count: 0 } }), { status: 200 });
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

describe('PlatformNotificationBell: idioma de la bandeja', () => {
  it('pide la bandeja con el idioma de la interfaz', async () => {
    const calls = stub_fetch();
    wrapper = mount(PlatformNotificationBell, { global: { plugins: [vuetify, make_i18n('it')] } });
    await flushPromises();
    const inbox = calls.filter((c) => c.url === '/bff/v1/api_notifications');
    expect(inbox.length).toBeGreaterThan(0);
    expect(inbox[0].lang).toBe('it');
  });

  it('al cambiar el idioma vuelve a pedirla en el idioma nuevo', async () => {
    const calls = stub_fetch();
    const i18n = make_i18n('it');
    wrapper = mount(PlatformNotificationBell, { global: { plugins: [vuetify, i18n] } });
    await flushPromises();
    const before = calls.filter((c) => c.url === '/bff/v1/api_notifications').length;
    i18n.global.locale.value = 'en';
    await flushPromises();
    const inbox = calls.filter((c) => c.url === '/bff/v1/api_notifications');
    expect(inbox.length).toBe(before + 1);
    expect(inbox[inbox.length - 1].lang).toBe('en');
  });
});
