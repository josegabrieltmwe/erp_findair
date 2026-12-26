import { afterEach, describe, expect, it, vi } from 'vitest';
import { mount, flushPromises, type VueWrapper } from '@vue/test-utils';
import { createI18n } from 'vue-i18n';
import { createVuetify } from 'vuetify';
import * as components from 'vuetify/components';
import * as directives from 'vuetify/directives';
import PlatformUserImpersonationDialog from './PlatformUserImpersonationDialog.vue';

/**
 * Modo «Abrir FindAir» del diálogo de suplantación (plan §9): un cliente de partner sin acceso al ERP se puede elegir,
 * se piden los clients de FindAir y el ticket sale por un POST de formulario, nunca por la URL.
 */

const vuetify = createVuetify({ components, directives });
const i18n = createI18n({ legacy: false, locale: 'es', fallbackLocale: 'es', messages: { es: {} }, missingWarn: false, fallbackWarn: false });

interface Call { url: string; method: string; body: string }

function stubBackend(opts: { clients?: unknown[]; ticketStatus?: number } = {}): Call[] {
  const calls: Call[] = [];
  const clients = opts.clients ?? [{ id: 40, name: 'FindAir Care4Cargo', origin: 'https://care4cargo.findair.net' }];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, method: init?.method ?? 'GET', body: String(init?.body ?? '') });
      const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
      if (url === '/bff/impersonation') return json({ partners: [{ id: 7794, rag_soc: 'Care 4 Cargo GmbH' }, { id: 1, rag_soc: 'TMWE' }] });
      if (url.startsWith('/bff/impersonation/user/customers')) {
        return json({ customers: [{ id: 95, name: 'Cli95', legal_name: 'Cliente 95 SRL', users: 3 }] });
      }
      if (url.startsWith('/bff/impersonation/user/eligible')) {
        return json({ users: [
          { id: 900, name: 'Ana Cliente', login: 'ana', email: 'a@x', eligible: false, reason: 'target_no_erp_access' },
          { id: 901, name: 'Yo', login: 'yo', email: 'y@x', eligible: false, reason: 'target_is_self' },
        ] });
      }
      if (url.startsWith('/bff/impersonation/user/findair-clients')) return json({ clients });
      if (url === '/bff/impersonation/user/findair') {
        return opts.ticketStatus && opts.ticketStatus !== 200
          ? json({ code: 'impersonation_not_allowed' }, opts.ticketStatus)
          : json({ ticket: 'T-SECRETO', entry_url: 'https://care4cargo.findair.net/?action=impersonate', expires_in: 60 });
      }
      return json({});
    }),
  );
  return calls;
}

let wrapper: VueWrapper | null = null;

afterEach(() => {
  wrapper?.unmount();
  wrapper = null;
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

async function open(): Promise<VueWrapper> {
  wrapper = mount(PlatformUserImpersonationDialog, { props: { modelValue: false }, attachTo: document.body, global: { plugins: [vuetify, i18n] } });
  await wrapper.setProps({ modelValue: true });
  await flushPromises();
  return wrapper;
}

async function pickPartnerAndMode(w: VueWrapper, mode: 'erp' | 'findair'): Promise<void> {
  const toggle = w.findComponent(components.VBtnToggle);
  toggle.vm.$emit('update:modelValue', mode);
  await flushPromises();
  w.findComponent(components.VAutocomplete).vm.$emit('update:modelValue', 7794);
  await flushPromises();
}

function listItems(): HTMLElement[] {
  return Array.from(document.body.querySelectorAll<HTMLElement>('.v-list-item'));
}

describe('PlatformUserImpersonationDialog: modo FindAir', () => {
  it('en modo ERP un usuario sin acceso al ERP no se puede elegir; en modo FindAir sí (salvo uno mismo)', async () => {
    stubBackend();
    const w = await open();
    await pickPartnerAndMode(w, 'erp');
    expect(listItems().map((i) => i.classList.contains('v-list-item--disabled'))).toEqual([true, true]);

    await pickPartnerAndMode(w, 'findair');
    expect(listItems().map((i) => i.classList.contains('v-list-item--disabled'))).toEqual([false, true]);
  });

  it('al elegir el usuario pide sus clients de FindAir y el boton abre FindAir con un POST de formulario', async () => {
    const calls = stubBackend();
    const submitted: Array<{ action: string; target: string; fields: Record<string, string> }> = [];
    const realCreate = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation(((tag: string) => {
      const el = realCreate(tag);
      if (tag === 'form') {
        (el as HTMLFormElement).submit = () => {
          const fields: Record<string, string> = {};
          new FormData(el as HTMLFormElement).forEach((v, k) => { fields[k] = String(v); });
          submitted.push({ action: (el as HTMLFormElement).action, target: (el as HTMLFormElement).target, fields });
        };
      }
      return el;
    }) as typeof document.createElement);

    const w = await open();
    await pickPartnerAndMode(w, 'findair');
    listItems()[0]?.click();
    await flushPromises();
    expect(calls.some((c) => c.url === '/bff/impersonation/user/findair-clients?user_id=900')).toBe(true);

    const textarea = document.body.querySelector('textarea') as HTMLTextAreaElement;
    textarea.value = 'Revisar la reserva del cliente';
    textarea.dispatchEvent(new Event('input'));
    await flushPromises();

    (document.body.querySelector('[data-testid="user-impersonation-start"]') as HTMLElement).click();
    await flushPromises();

    const post = calls.find((c) => c.url === '/bff/impersonation/user/findair');
    expect(post?.method).toBe('POST');
    expect(JSON.parse(post?.body ?? '{}')).toEqual({ user_id: 900, client_id: 40, reason: 'Revisar la reserva del cliente' });
    expect(submitted).toHaveLength(1);
    expect(submitted[0]?.action).toBe('https://care4cargo.findair.net/?action=impersonate');
    expect(submitted[0]?.target).toBe('_blank');
    expect(submitted[0]?.fields).toEqual({ ticket: 'T-SECRETO' });
    expect(submitted[0]?.action).not.toContain('T-SECRETO');
    expect(document.body.querySelector('form')).toBeNull();
    expect(w.emitted('update:modelValue')?.at(-1)).toEqual([false]);
  });

  it('sin clients de FindAir muestra el aviso y no deja abrir', async () => {
    stubBackend({ clients: [] });
    const w = await open();
    await pickPartnerAndMode(w, 'findair');
    listItems()[0]?.click();
    await flushPromises();
    expect(document.body.querySelector('[data-testid="user-impersonation-no-clients"]')).not.toBeNull();
    expect((document.body.querySelector('[data-testid="user-impersonation-start"]') as HTMLButtonElement).disabled).toBe(true);
  });

  it('un rechazo del ticket muestra el error y no abre ninguna ventana', async () => {
    stubBackend({ ticketStatus: 403 });
    const submit = vi.fn();
    const realCreate = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation(((tag: string) => {
      const el = realCreate(tag);
      if (tag === 'form') (el as HTMLFormElement).submit = submit;
      return el;
    }) as typeof document.createElement);
    const w = await open();
    await pickPartnerAndMode(w, 'findair');
    listItems()[0]?.click();
    await flushPromises();
    const textarea = document.body.querySelector('textarea') as HTMLTextAreaElement;
    textarea.value = 'Revisar la reserva del cliente';
    textarea.dispatchEvent(new Event('input'));
    await flushPromises();
    (document.body.querySelector('[data-testid="user-impersonation-start"]') as HTMLElement).click();
    await flushPromises();
    expect(submit).not.toHaveBeenCalled();
    expect(document.body.querySelector('[role="alert"]')).not.toBeNull();
  });

  it('el segundo autocomplete (cliente del partner) solo sale en modo FindAir y pide los clientes al servidor', async () => {
    const calls = stubBackend();
    const w = await open();
    await pickPartnerAndMode(w, 'erp');
    expect(document.body.querySelector('[data-testid="user-impersonation-customer"]')).toBeNull();
    expect(calls.some((c) => c.url.startsWith('/bff/impersonation/user/customers'))).toBe(false);

    await pickPartnerAndMode(w, 'findair');
    expect(calls.some((c) => c.url.startsWith('/bff/impersonation/user/customers?partner_id=7794'))).toBe(true);
    expect(w.findAllComponents(components.VAutocomplete)).toHaveLength(2);
  });

  it('elegir un cliente lista los usuarios de ESA anagrafica y «propio partner» vuelve a la del partner', async () => {
    const calls = stubBackend();
    const w = await open();
    await pickPartnerAndMode(w, 'findair');
    const customer = w.findAllComponents(components.VAutocomplete)[1];
    customer?.vm.$emit('update:modelValue', 95);
    await flushPromises();
    const last = () => calls.filter((c) => c.url.startsWith('/bff/impersonation/user/eligible')).at(-1)?.url ?? '';
    expect(last()).toContain('anagrafica_id=95');

    customer?.vm.$emit('update:modelValue', 0);
    await flushPromises();
    expect(last()).toContain('anagrafica_id=7794');
  });

  it('al volver al modo ERP se descarta el cliente y se listan otra vez los usuarios del partner', async () => {
    const calls = stubBackend();
    const w = await open();
    await pickPartnerAndMode(w, 'findair');
    w.findAllComponents(components.VAutocomplete)[1]?.vm.$emit('update:modelValue', 95);
    await flushPromises();
    w.findComponent(components.VBtnToggle).vm.$emit('update:modelValue', 'erp');
    await flushPromises();
    const last = calls.filter((c) => c.url.startsWith('/bff/impersonation/user/eligible')).at(-1)?.url ?? '';
    expect(last).toContain('anagrafica_id=7794');
  });

  it('con TMWE como partner se pueden elegir sus clientes directos, pero no los usuarios del propio TMWE', async () => {
    const calls = stubBackend();
    const w = await open();
    w.findComponent(components.VBtnToggle).vm.$emit('update:modelValue', 'findair');
    await flushPromises();
    w.findComponent(components.VAutocomplete).vm.$emit('update:modelValue', 1);
    await flushPromises();
    expect(document.body.querySelector('[data-testid="user-impersonation-customer"]')).not.toBeNull();
    expect(calls.some((c) => c.url.startsWith('/bff/impersonation/user/customers?partner_id=1'))).toBe(true);
    const enabled = () => Array.from(document.body.querySelectorAll('.pui-list .v-list-item:not(.v-list-item--disabled)'));
    expect(enabled()).toHaveLength(0);
    w.findAllComponents(components.VAutocomplete)[1]?.vm.$emit('update:modelValue', 95);
    await flushPromises();
    expect(enabled().length).toBeGreaterThan(0);
  });
});
