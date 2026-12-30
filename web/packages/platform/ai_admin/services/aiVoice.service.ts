import { http } from '../../anagrafiche/services/http';

/** Panel de la voz del copiloto (`api_admin_ai_voice`, solo TMWE). */
export interface AiVoiceOverview {
  available: boolean;
  enabled: boolean;
  partners_enabled: boolean;
  model: string;
  models: string[];
  limits: Record<string, number>;
  ranges: Record<string, { default: number; min: number; max: number }>;
  usage: { today_seconds: number; month_seconds: number; partners_today_seconds: number };
  users: Array<{ user_id: number; sessions: number; tool_calls: number; seconds: number }>;
  active: Array<{ id: number; user_id: number; model: string; started_at: string; max_seconds: number }>;
}

interface Envelope<T> {
  success: boolean;
  data: T;
  error?: string;
}

async function call<T>(method: 'GET' | 'PUT' | 'POST', body?: Record<string, unknown>): Promise<T> {
  const res = await http<Envelope<T>>('/api_admin_ai_voice', method === 'GET' ? {} : { method, body });
  if (!res.success) throw new Error(res.error ?? 'error');
  return res.data;
}

export const aiVoiceService = {
  overview: () => call<AiVoiceOverview>('GET'),
  save: (key: string, value: string) => call<unknown>('PUT', { key, value }),
  hangup: (id: number) => call<{ ended: boolean }>('POST', { end: id }),
};

export function voiceMinutes(seconds: number): number {
  return Math.round((seconds / 60) * 10) / 10;
}
