import { http } from '../../anagrafiche/services/http';

/**
 * Proveedores con coste por API (Forward Air, Ágora...). Backend: api_admin_supplier_sources, _services y _listini
 * (admin_only, solo TMWE). Ver docs/02-arquitectura/decisiones/proveedores-api-arquitectura.md del API.
 */

export interface SupplierCapabilities {
  bookable: boolean;
  quote_only: boolean;
  [k: string]: unknown;
}

export interface SupplierSource {
  code: string;
  supplier_id: number;
  supplier_name: string;
  flag: string;
  enabled: boolean;
  capabilities: SupplierCapabilities;
  services_total: number;
  services?: SupplierServiceRow[];
}

export interface SupplierProvisioning {
  header_id: number;
  pack_id: number;
  api: boolean;
  own_service_id: number;
}

export interface SupplierServiceRow {
  id_servizio_fornitore: number;
  descr?: string;
  variant: string | null;
  provisioning: SupplierProvisioning;
}

export interface ProvisionResult {
  header_id: number;
  pack_id: number;
  created: { header: boolean; pack: boolean; marked: boolean };
}

interface Envelope<T> {
  success?: boolean;
  error?: string;
  data?: T;
}

function unwrap<T>(raw: Envelope<T>, fallback: string): T {
  if (raw?.success === false || raw?.data === undefined) throw new Error(raw?.error || fallback);
  return raw.data;
}

export const supplierSourcesService = {
  async list(): Promise<SupplierSource[]> {
    return unwrap(await http<Envelope<SupplierSource[]>>('/api_admin_supplier_sources'), 'Failed to load sources');
  },

  async get(code: string): Promise<SupplierSource> {
    return unwrap(await http<Envelope<SupplierSource>>('/api_admin_supplier_sources', { query: { code } }), 'Failed to load source');
  },

  async assign(source: string, id_servizio_fornitore: number, variant: string | null): Promise<void> {
    const raw = await http<Envelope<unknown>>('/api_admin_supplier_services', {
      method: 'POST',
      body: { source, id_servizio_fornitore, variant: variant ?? '' },
    });
    unwrap(raw, 'Assign failed');
  },

  async unassign(id_servizio_fornitore: number): Promise<void> {
    unwrap(await http<Envelope<unknown>>('/api_admin_supplier_services', { method: 'DELETE', query: { id_servizio_fornitore: String(id_servizio_fornitore) } }), 'Unassign failed');
  },

  async provision(source: string, id_servizio_fornitore: number, own_service_id: number, currency: string): Promise<ProvisionResult> {
    return unwrap(
      await http<Envelope<ProvisionResult>>('/api_admin_supplier_listini', {
        method: 'POST',
        body: { action: 'provision', source, id_servizio_fornitore, own_service_id, currency },
      }),
      'Provision failed',
    );
  },
};
