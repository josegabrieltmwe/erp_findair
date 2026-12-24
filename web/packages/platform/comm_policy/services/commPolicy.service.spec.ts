import { describe, expect, it, vi, beforeEach } from 'vitest';

const http = vi.fn();
vi.mock('../../anagrafiche/services/http', () => ({ http: (...a: unknown[]) => http(...a) }));

import { commPolicyService, parseUtc } from './commPolicy.service';

describe('commPolicyService', () => {
  beforeEach(() => http.mockReset());

  it('mapea la respuesta del API', async () => {
    http.mockResolvedValue({
      success: true,
      data: {
        comms_enabled: false,
        redirect_to: 'a@b.com',
        redirect_until: '2026-12-30 10:00:00',
        redirect_active: true,
        reason: 'prueba',
        history: [{ comms_enabled: 'N', redirect_to: null, redirect_until: null, reason: null, changed_at: '2026-12-25 09:00:00' }],
      },
    });
    const p = await commPolicyService.get(5);
    expect(http).toHaveBeenCalledWith('/api_anagrafica_comm_policy', { query: { id_anagrafica: 5 } });
    expect(p.commsEnabled).toBe(false);
    expect(p.redirectActive).toBe(true);
    expect(p.history[0].commsEnabled).toBe(false);
  });

  it('guarda con PUT y los nombres del API', async () => {
    http.mockResolvedValue({ success: true, data: { comms_enabled: true, redirect_to: null, redirect_until: null, redirect_active: false, reason: null } });
    await commPolicyService.save(5, { commsEnabled: true, redirectTo: 'x@y.com', redirectUntil: '2026-12-30T10:00:00.000Z' });
    expect(http.mock.calls[0][1].method).toBe('PUT');
    expect(http.mock.calls[0][1].body).toMatchObject({ id_anagrafica: 5, comms_enabled: true, redirect_to: 'x@y.com' });
  });

  it('lanza si el API responde success=false', async () => {
    http.mockResolvedValue({ success: false, error: 'nope' });
    await expect(commPolicyService.get(1)).rejects.toThrow('nope');
  });

  it('parseUtc interpreta la fecha como UTC', () => {
    expect(parseUtc('2026-12-30 10:00:00')?.toISOString()).toBe('2026-12-30T10:00:00.000Z');
    expect(parseUtc(null)).toBeNull();
  });
});
