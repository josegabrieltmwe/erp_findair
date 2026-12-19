import { describe, it, expect, vi, beforeEach } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import { createI18n } from 'vue-i18n';
import { createPinia, setActivePinia } from 'pinia';
import { createVuetify } from 'vuetify';
import * as components from 'vuetify/components';
import * as directives from 'vuetify/directives';
import AgoraCredentialsPage from './AgoraCredentialsPage.vue';

const list = vi.fn();
const verify = vi.fn();
vi.mock('../../service_credentials/services/serviceCredentials.service', () => ({
  serviceCredentialsService: {
    list: (...a: unknown[]) => list(...a),
    verify: (...a: unknown[]) => verify(...a),
    create: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
  },
}));
vi.mock('../../listini/components/CmAnagraficaAutocomplete.vue', () => ({ default: { template: '<div />' } }));
vi.mock('../../anagrafiche/components/CmSectionHeader.vue', () => ({ default: { template: '<div />' } }));


function mountPage() {
  const i18n = createI18n({ legacy: false, locale: 'es', missingWarn: false, fallbackWarn: false, messages: { es: {} } });
  return mount(AgoraCredentialsPage, {
    global: { plugins: [i18n, createVuetify({ components, directives }), createPinia()] },
  });
}

describe('AgoraCredentialsPage', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    list.mockReset();
    verify.mockReset();
  });

  it('sin partner pide solo las credenciales de la casa de Agora y pinta una única tarjeta, la de producción', async () => {
    list.mockResolvedValue([
      { id: 4, courier_code: 'agora', environment: 'sandbox', oauth_client_id: 'old_sandbox', oauth_client_secret: '********' },
      { id: 5, courier_code: 'agora', environment: 'production', oauth_client_id: 'client_x', oauth_client_secret: '********' },
    ]);
    const w = mountPage();
    await flushPromises();
    expect(list).toHaveBeenCalledWith({ courier_code: 'agora', house: true });
    const card = w.find('[data-test="agora-card-production"]');
    expect(card.text()).toContain('client_x');
    expect(card.text()).not.toContain('old_sandbox');
    expect(w.find('[data-test="agora-card-sandbox"]').exists()).toBe(false);
  });
});
