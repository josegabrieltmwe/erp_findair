import { beforeEach, describe, expect, it, vi } from 'vitest';

const http = vi.fn();
vi.mock('../../anagrafiche/services/http', () => ({ http }));

const { bookingMailService, isBookingMailUnavailable } = await import('./bookingMail.service');
const { ApiError } = await import('../../anagrafiche/services/api.types');

beforeEach(() => http.mockReset());

describe('bookingMailService', () => {
  it('lee los contactos desactivados de una anagrafica', async () => {
    http.mockResolvedValue({ success: true, data: { disabled: ['7', 9] } });
    expect(await bookingMailService.disabledContacts(77)).toEqual([7, 9]);
    expect(http).toHaveBeenCalledWith('/api_anagrafica_contact_booking_mail', { query: { id_anagrafica: 77 } });
  });

  it('normaliza la lista de correos del partner', async () => {
    http.mockResolvedValue({
      success: true,
      data: { items: [{ id: '1', email: 'a@p.test', attivo: 'N', updated_at: '2026-12-15 10:00:00' }], default_email: 'booking@tmwe.it' },
    });
    expect(await bookingMailService.list(9)).toEqual({
      items: [{ id: 1, email: 'a@p.test', enabled: false, updatedAt: '2026-12-15 10:00:00' }],
      defaultEmail: 'booking@tmwe.it',
    });
  });

  it('un cambio solo envía lo que cambia', async () => {
    http.mockResolvedValue({ success: true, data: { items: [] } });
    await bookingMailService.update(1, { enabled: false });
    expect(http).toHaveBeenCalledWith('/api_anagrafica_booking_mail', { method: 'PUT', body: { id: 1, enabled: false } });
  });

  it('propaga el error del API y reconoce el 501', async () => {
    http.mockResolvedValue({ success: false, error: 'Sin acceso' });
    await expect(bookingMailService.setContact(7, true)).rejects.toThrow('Sin acceso');
    expect(isBookingMailUnavailable(new ApiError('x', 501))).toBe(true);
    expect(isBookingMailUnavailable(new ApiError('x', 403))).toBe(false);
  });
});
