import { describe, it, expect, vi, beforeEach } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import { createI18n } from 'vue-i18n';
import { createPinia, setActivePinia } from 'pinia';
import { createVuetify } from 'vuetify';
import * as components from 'vuetify/components';
import * as directives from 'vuetify/directives';
import SupplierSourcesPage from './SupplierSourcesPage.vue';

const list = vi.fn();
const get = vi.fn();
const assign = vi.fn();
vi.mock('../services/supplierSources.service', () => ({
  supplierSourcesService: {
    list: (...a: unknown[]) => list(...a),
    get: (...a: unknown[]) => get(...a),
    assign: (...a: unknown[]) => assign(...a),
    unassign: vi.fn(),
    provision: vi.fn(),
  },
}));
vi.mock('../../anagrafiche/components/CmSectionHeader.vue', () => ({ default: { template: '<div />' } }));

const forwardAir = { code: 'forward_air', supplier_id: 6, supplier_name: 'Forward Air', flag: 'FORWARD_AIR_RATES', enabled: false, capabilities: { bookable: true, quote_only: false }, services_total: 27 };

function mountPage() {
  const i18n = createI18n({ legacy: false, locale: 'es', missingWarn: false, fallbackWarn: false, messages: { es: { supplier_sources: { services_count: '{n} servicios' } } } });
  return mount(SupplierSourcesPage, { global: { plugins: [i18n, createVuetify({ components, directives }), createPinia()] } });
}

describe('SupplierSourcesPage', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    [list, get, assign].forEach((m) => m.mockReset());
  });

  it('pinta una tarjeta por fuente con su interruptor', async () => {
    list.mockResolvedValue([forwardAir]);
    const w = mountPage();
    await flushPromises();
    const card = w.find('[data-test="source-forward_air"]');
    expect(card.exists()).toBe(true);
    expect(card.text()).toContain('FORWARD_AIR_RATES');
    expect(card.text()).toContain('27 servicios');
  });

  it('al elegir una fuente carga sus servicios y ofrece aprovisionar solo los que no tienen listino', async () => {
    list.mockResolvedValue([forwardAir]);
    get.mockResolvedValue({
      ...forwardAir,
      services: [
        { id_servizio_fornitore: 1476, descr: 'US - Pick up JFK', variant: 'standard', provisioning: { header_id: 1, pack_id: 2, api: true, own_service_id: 9 } },
        { id_servizio_fornitore: 1477, descr: 'Otro', variant: null, provisioning: { header_id: 0, pack_id: 0, api: false, own_service_id: 0 } },
      ],
    });
    const w = mountPage();
    await flushPromises();
    await w.find('[data-test="source-forward_air"] button').trigger('click');
    await flushPromises();
    expect(get).toHaveBeenCalledWith('forward_air');
    expect(w.find('[data-test="services-table"]').text()).toContain('US - Pick up JFK');
    expect(w.find('[data-test="prov-1476"]').exists()).toBe(false);
    expect(w.find('[data-test="prov-1477"]').exists()).toBe(true);
  });

  it('muestra el error si la lista falla', async () => {
    list.mockRejectedValue(new Error('boom'));
    const w = mountPage();
    await flushPromises();
    expect(w.text()).toContain('boom');
  });
});
