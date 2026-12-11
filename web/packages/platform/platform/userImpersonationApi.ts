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
