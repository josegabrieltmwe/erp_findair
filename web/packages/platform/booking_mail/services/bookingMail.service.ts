import { http } from '../../anagrafiche/services/http';
import { ApiError } from '../../anagrafiche/services/api.types';

/**
 * Quién recibe los correos de una reserva:
 *  - contactos del cliente (`api_anagrafica_contact_booking_mail`): la reciben salvo que se desactive;
 *  - correos del partner (`api_anagrafica_booking_mail`): los gestionan TMWE y el administrador del partner.
 * El API responde 501 mientras las tablas no estén creadas en ese servidor.
 */
const CONTACT_ENDPOINT = '/api_anagrafica_contact_booking_mail';
const PARTNER_ENDPOINT = '/api_anagrafica_booking_mail';

export interface BookingMailAddress {
  id: number;
  email: string;
  enabled: boolean;
  updatedAt: string | null;
}

export interface BookingMailList {
  items: BookingMailAddress[];
  defaultEmail: string;
}

interface RawList {
  items?: { id: number | string; email: string; attivo: string; updated_at?: string | null }[];
  default_email?: string;
}

interface Envelope<T> {
  success?: boolean;
  data?: T;
  error?: string;
}

export function isBookingMailUnavailable(e: unknown): boolean {
  return e instanceof ApiError && e.status === 501;
}

function unwrap<T>(raw: Envelope<T> | undefined): T {
  if (!raw || raw.success === false) throw new Error(raw?.error || 'Request failed');
  return raw.data as T;
}

function toList(raw: Envelope<RawList> | undefined): BookingMailList {
  const data = unwrap(raw);
  return {
    items: (data?.items ?? []).map((r) => ({
      id: Number(r.id),
      email: r.email,
      enabled: r.attivo === 'S',
      updatedAt: r.updated_at ?? null,
    })),
    defaultEmail: data?.default_email ?? '',
  };
}

export const bookingMailService = {
  /** Ids de los contactos de la anagrafica que NO reciben la confirmación. */
  async disabledContacts(idAnagrafica: number): Promise<number[]> {
    const raw = await http<Envelope<{ disabled?: number[] }>>(CONTACT_ENDPOINT, {
      query: { id_anagrafica: idAnagrafica },
    });
    return (unwrap(raw)?.disabled ?? []).map(Number);
  },

  async setContact(id: number, enabled: boolean): Promise<void> {
    unwrap(await http<Envelope<unknown>>(CONTACT_ENDPOINT, { method: 'POST', body: { id, enabled } }));
  },

  async list(idPartner: number): Promise<BookingMailList> {
    return toList(await http<Envelope<RawList>>(PARTNER_ENDPOINT, { query: { id_partner: idPartner } }));
  },

  async add(idPartner: number, email: string): Promise<BookingMailList> {
    return toList(
      await http<Envelope<RawList>>(PARTNER_ENDPOINT, { method: 'POST', body: { id_partner: idPartner, email } }),
    );
  },

  async update(id: number, patch: { email?: string; enabled?: boolean }): Promise<BookingMailList> {
    return toList(await http<Envelope<RawList>>(PARTNER_ENDPOINT, { method: 'PUT', body: { id, ...patch } }));
  },

  async remove(id: number): Promise<BookingMailList> {
    return toList(await http<Envelope<RawList>>(PARTNER_ENDPOINT, { method: 'DELETE', body: { id } }));
  },
};
