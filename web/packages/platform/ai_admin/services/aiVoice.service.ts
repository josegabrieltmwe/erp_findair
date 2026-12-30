import { http } from '../../anagrafiche/services/http';

/** Panel de la voz del copiloto (`api_admin_ai_voice`, solo TMWE). */
export interface AiVoiceOverview {
  available: boolean;
  enabled: boolean;
  partners_enabled: boolean;
  transcripts_enabled: boolean;
  listener_running: boolean;
  model: string;
  models: string[];
  limits: Record<string, number>;
  ranges: Record<string, { default: number; min: number; max: number }>;
  usage: { today_seconds: number; month_seconds: number; partners_today_seconds: number };
  users: Array<{ user_id: number; sessions: number; tool_calls: number; seconds: number }>;
  active: Array<{ id: number; user_id: number; model: string; started_at: string; max_seconds: number }>;
}

export interface AiVoiceConversation {
  id: number;
  user_id: number;
  user_name: string;
  actor_name?: string;
  partner_id: number | null;
  partner_name: string;
  started_at: string;
  seconds: number | null;
  tool_calls: number;
  messages: number;
  preserved: boolean;
  transcript: 'none' | 'listening' | 'complete' | 'partial' | 'deleted';
}

export interface AiVoiceHistory {
  items: AiVoiceConversation[];
  more: boolean;
  /** Puede preservar y borrar: solo el administrador máximo. */
  can_manage: boolean;
  users: Array<{ id: number; name: string | null }>;
  partners: Array<{ id: number; name: string | null }>;
}

export interface AiVoiceHistoryFilters {
  from?: string;
  to?: string;
  user_id?: number | null;
  partner_id?: number | null;
  preserved?: boolean;
}

export interface AiVoiceMessage {
  role: 'user' | 'assistant';
  content: string;
  created_at: string;
}

interface Envelope<T> {
  success: boolean;
  data: T;
  error?: string;
}

async function call<T>(method: 'GET' | 'PUT' | 'POST' | 'DELETE', body?: Record<string, unknown>, query = ''): Promise<T> {
  const res = await http<Envelope<T>>(`/api_admin_ai_voice${query}`, method === 'GET' ? {} : { method, body });
  if (!res.success) throw new Error(res.error ?? 'error');
  return res.data;
}

export const aiVoiceService = {
  overview: () => call<AiVoiceOverview>('GET'),
  save: (key: string, value: string) => call<unknown>('PUT', { key, value }),
  hangup: (id: number) => call<{ ended: boolean }>('POST', { end: id }),
  history: (filters: AiVoiceHistoryFilters, offset = 0) => {
    const query = new URLSearchParams({ history: '1', offset: String(offset) });
    for (const [key, value] of Object.entries(filters)) if (value) query.set(key, value === true ? '1' : String(value));
    return call<AiVoiceHistory>('GET', undefined, `?${query}`);
  },
  conversation: (id: number) => call<{ messages: AiVoiceMessage[] }>('GET', undefined, `?session=${id}`),
  preserve: (id: number, keep: boolean) => call<{ preserved: boolean }>('POST', { preserve: id, keep: keep ? 1 : 0 }),
  erase: (id: number) => call<{ deleted: boolean }>('DELETE', undefined, `?session=${id}`),
};

export function voiceMinutes(seconds: number): number {
  return Math.round((seconds / 60) * 10) / 10;
}
