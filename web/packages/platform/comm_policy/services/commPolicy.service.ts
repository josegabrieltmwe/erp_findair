import { http } from '../../anagrafiche/services/http';
import { ApiError } from '../../anagrafiche/services/api.types';

/** Switch de comunicaciones y desvío temporal de una anagrafica (`api_anagrafica_comm_policy`). 501 = tablas sin crear. */
const ENDPOINT = '/api_anagrafica_comm_policy';

export interface CommPolicyHistoryItem {
  commsEnabled: boolean;
  redirectTo: string | null;
  redirectUntil: string | null;
  reason: string | null;
  changedAt: string;
}

export interface CommPolicy {
  commsEnabled: boolean;
  redirectTo: string | null;
  /** UTC, `YYYY-MM-DD HH:mm:ss`. */
  redirectUntil: string | null;
  redirectActive: boolean;
  reason: string | null;
  history: CommPolicyHistoryItem[];
}

export interface CommPolicyInput {
  commsEnabled: boolean;
  redirectTo?: string;
  /** ISO 8601 con zona. */
  redirectUntil?: string;
  reason?: string;
}

interface Raw {
  comms_enabled: boolean;
  redirect_to: string | null;
  redirect_until: string | null;
  redirect_active: boolean;
  reason: string | null;
  history?: { comms_enabled: string; redirect_to: string | null; redirect_until: string | null; reason: string | null; changed_at: string }[];
}

interface Envelope {
  success?: boolean;
  data?: Raw;
  error?: string;
}

export function isCommPolicyUnavailable(e: unknown): boolean {
  return e instanceof ApiError && e.status === 501;
}

function toPolicy(raw: Envelope | undefined): CommPolicy {
  if (!raw || raw.success === false || !raw.data) throw new Error(raw?.error || 'Request failed');
  const d = raw.data;
  return {
    commsEnabled: d.comms_enabled !== false,
    redirectTo: d.redirect_to ?? null,
    redirectUntil: d.redirect_until ?? null,
    redirectActive: !!d.redirect_active,
    reason: d.reason ?? null,
    history: (d.history ?? []).map((h) => ({
      commsEnabled: h.comms_enabled !== 'N',
      redirectTo: h.redirect_to ?? null,
      redirectUntil: h.redirect_until ?? null,
      reason: h.reason ?? null,
      changedAt: h.changed_at,
    })),
  };
}

/** `YYYY-MM-DD HH:mm:ss` en UTC → `Date`. */
export function parseUtc(value: string | null): Date | null {
  if (!value) return null;
  const d = new Date(`${value.replace(' ', 'T')}Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}

export const commPolicyService = {
  async get(idAnagrafica: number): Promise<CommPolicy> {
    return toPolicy(await http<Envelope>(ENDPOINT, { query: { id_anagrafica: idAnagrafica } }));
  },

  async save(idAnagrafica: number, input: CommPolicyInput): Promise<CommPolicy> {
    return toPolicy(
      await http<Envelope>(ENDPOINT, {
        method: 'PUT',
        body: {
          id_anagrafica: idAnagrafica,
          comms_enabled: input.commsEnabled,
          redirect_to: input.redirectTo ?? '',
          redirect_until: input.redirectUntil ?? '',
          reason: input.reason ?? '',
        },
      }),
    );
  },
};
