/**
 * Cliente de la suplantación de USUARIO (`/bff/impersonation/user`). El BFF añade el CSRF (installBffFetch) y el
 * backend decide y audita; aquí solo se transporta y se traduce el código de error a una clave i18n.
 */
export interface EligibleUser {
  id: number;
  name: string;
  login: string;
  email: string;
  eligible: boolean;
  reason: string | null;
}

export interface ImpersonablePartner {
  id: number;
  rag_soc: string;
}

export interface FindairClient {
  id: number;
  name: string;
  origin: string;
}

/** Anagrafica cliente de un partner (segundo autocomplete del modo FindAir). */
export interface PartnerCustomer {
  id: number;
  name: string;
  legal_name: string;
  users: number;
}

export interface FindairTicket {
  ticket: string;
  entry_url: string;
  expires_in: number;
}

const ENDPOINT = '/bff/impersonation/user';

/** Código de error del BFF → clave i18n bajo `platform.user_impersonation`. */
export function errorKey(code: string | undefined, status: number): string {
  switch (code) {
    case 'impersonation_not_allowed':
    case 'not_tmwe':
      return 'err_not_allowed';
    case 'user_impersonation_unavailable':
      return 'err_unavailable';
    case 'rate_limited':
      return 'err_rate';
    case 'reason_invalid':
      return 'err_reason';
    default:
      return status === 429 ? 'err_rate' : 'err_generic';
  }
}

/** Clave i18n del motivo por el que un usuario no es suplantable (el backend manda un código estable). */
export function ineligibleKey(reason: string | null): string {
  const known = ['target_is_tmwe_staff', 'target_no_erp_access', 'target_not_found', 'target_is_self'];
  return reason !== null && known.includes(reason) ? `reason_${reason}` : 'not_eligible';
}

async function jsonOf(r: Response): Promise<Record<string, unknown>> {
  try {
    const body = (await r.json()) as Record<string, unknown>;
    return body !== null && typeof body === 'object' ? body : {};
  } catch {
    return {};
  }
}

/** Partners entre los que elegir (el mismo listado que el selector de partner). */
export async function listPartners(): Promise<ImpersonablePartner[]> {
  const r = await fetch('/bff/impersonation', { credentials: 'include', headers: { Accept: 'application/json' } });
  if (!r.ok) return [];
  const body = await jsonOf(r);
  const data = (body.data ?? body) as { partners?: ImpersonablePartner[] };
  return (Array.isArray(data.partners) ? data.partners : [])
    .map((p) => ({ id: Number(p.id), rag_soc: String(p.rag_soc ?? '') }))
    .filter((p) => p.id >= 1);
}

export async function listEligibleUsers(anagraficaId: number, q: string, signal?: AbortSignal): Promise<EligibleUser[]> {
  const params = new URLSearchParams({ anagrafica_id: String(anagraficaId), q });
  const r = await fetch(`${ENDPOINT}/eligible?${params.toString()}`, { credentials: 'include', headers: { Accept: 'application/json' }, signal });
  if (!r.ok) throw new Error(`eligible: ${r.status}`);
  const body = await jsonOf(r);
  const users = Array.isArray(body.users) ? (body.users as EligibleUser[]) : [];
  return users.map((u) => ({ ...u, id: Number(u.id), eligible: u.eligible === true, reason: u.reason ?? null }));
}

/** Clientes (anagrafiche) de un partner, con su número de usuarios. Búsqueda en el servidor: hay partners con cientos. */
export async function listPartnerCustomers(partnerId: number, q: string, signal?: AbortSignal): Promise<PartnerCustomer[]> {
  const params = new URLSearchParams({ partner_id: String(partnerId), q });
  const r = await fetch(`${ENDPOINT}/customers?${params.toString()}`, { credentials: 'include', headers: { Accept: 'application/json' }, signal });
  if (!r.ok) throw new Error(`customers: ${r.status}`);
  const body = await jsonOf(r);
  const rows = Array.isArray(body.customers) ? (body.customers as PartnerCustomer[]) : [];
  return rows
    .map((c) => ({ id: Number(c.id), name: String(c.name ?? ''), legal_name: String(c.legal_name ?? ''), users: Number(c.users ?? 0) }))
    .filter((c) => c.id > 1);
}

export type StartResult = { ok: true } | { ok: false; key: string };

export async function startUserImpersonation(userId: number, reason: string): Promise<StartResult> {
  try {
    const r = await fetch(ENDPOINT, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ user_id: userId, reason }),
    });
    if (r.ok) return { ok: true };
    const body = await jsonOf(r);
    return { ok: false, key: errorKey(typeof body.code === 'string' ? body.code : undefined, r.status) };
  } catch {
    return { ok: false, key: 'err_generic' };
  }
}

/** Clients de FindAir a los que se puede entrar como el usuario (vacío si no hay ninguno). */
export async function listFindairClients(userId: number, signal?: AbortSignal): Promise<FindairClient[]> {
  const params = new URLSearchParams({ user_id: String(userId) });
  const r = await fetch(`${ENDPOINT}/findair-clients?${params.toString()}`, { credentials: 'include', headers: { Accept: 'application/json' }, signal });
  if (!r.ok) throw new Error(`findair-clients: ${r.status}`);
  const body = await jsonOf(r);
  const clients = Array.isArray(body.clients) ? (body.clients as FindairClient[]) : [];
  return clients
    .map((c) => ({ id: Number(c.id), name: String(c.name ?? ''), origin: String(c.origin ?? '') }))
    .filter((c) => c.id > 0);
}

export type TicketResult = ({ ok: true } & FindairTicket) | { ok: false; key: string };

/** Pide el ticket de entrada a FindAir. No cambia la sesión del ERP: el administrador sigue siendo él. */
export async function requestFindairTicket(userId: number, clientId: number, reason: string): Promise<TicketResult> {
  try {
    const r = await fetch(`${ENDPOINT}/findair`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ user_id: userId, client_id: clientId, reason }),
    });
    const body = await jsonOf(r);
    if (r.ok && typeof body.ticket === 'string' && typeof body.entry_url === 'string' && body.ticket !== '') {
      return { ok: true, ticket: body.ticket, entry_url: body.entry_url, expires_in: Number(body.expires_in ?? 60) };
    }
    return { ok: false, key: errorKey(typeof body.code === 'string' ? body.code : undefined, r.status) };
  } catch {
    return { ok: false, key: 'err_generic' };
  }
}

/**
 * Abre FindAir en una ventana NUEVA con un POST de formulario: el ticket va en el cuerpo, nunca en la URL (no queda en
 * historial, logs ni Referer). `entry_url` debe ser https. El formulario lleva `rel="noopener"`: FindAir no recibe
 * `window.opener`. Se retira del DOM al instante para que el ticket no quede en la página.
 */
export function openFindairWithTicket(entryUrl: string, ticket: string, doc: Document = document): boolean {
  let url: URL;
  try {
    url = new URL(entryUrl);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:') return false;

  const form = doc.createElement('form');
  form.method = 'POST';
  form.action = url.toString();
  form.target = '_blank';
  form.rel = 'noopener';
  form.style.display = 'none';
  const input = doc.createElement('input');
  input.type = 'hidden';
  input.name = 'ticket';
  input.value = ticket;
  form.appendChild(input);
  doc.body.appendChild(form);
  try {
    form.submit();
  } finally {
    doc.body.removeChild(form);
  }
  return true;
}

/** Termina la suplantación y devuelve la sesión al administrador real. */
export async function endUserImpersonation(): Promise<boolean> {
  try {
    const r = await fetch(ENDPOINT, { method: 'DELETE', credentials: 'include', headers: { Accept: 'application/json' } });
    // 409 not_impersonating: ya no había suplantación (otra pestaña la terminó); recargar deja la SPA en su estado real.
    return r.ok || r.status === 409;
  } catch {
    return false;
  }
}

/** mm:ss restantes (nunca negativo). */
export function formatRemaining(expiresAt: number, now: number): string {
  const left = Math.max(0, Math.floor(expiresAt - now));
  const m = Math.floor(left / 60);
  const s = left % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
