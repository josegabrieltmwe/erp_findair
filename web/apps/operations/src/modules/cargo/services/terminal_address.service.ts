/**
 * Dirección de entrega (`C`) de un terminal aéreo y su propagación a los tramos express de un cargo.
 *
 *  - `api_terminals_address_suggest` (solo personal TMWE): Google Places (o, de respaldo, la IA) PROPONE una dirección
 *    (`suggest`, no guarda nada) y
 *    la persona la acepta/corrige (`accept`, guarda en la BD para las siguientes peticiones).
 *  - `api_cargo_leg_terminal_sync`: tramos del cargo con la dirección de terminal vieja, y su actualización a petición.
 */

import { http } from "@cargo/services/http";

export interface TerminalAddressFields {
  nome: string;
  address: string;
  cap: string;
  citta: string;
  prov: string;
  iso_paese: string;
  tel: string;
}

export interface TerminalAddressSuggestion {
  terminal: {
    id: number;
    sigla: string;
    nome: string;
    citta: string;
    iso_paese: string;
  };
  suggestion: TerminalAddressFields;
  /** `high` solo si la distancia al aeropuerto es corta (Google) o el modelo la conoce (IA). */
  confidence: "high" | "medium" | "low";
  notes: string;
  verified: false;
  /** `google`: lugar real de Places verificado en el servidor; `ai`: memoria del modelo, sin verificar. */
  source: "google" | "ai";
  place_id?: string;
  maps_url?: string;
  distance_km?: number | null;
}

export type LegRole = "pickup" | "delivery";

export interface LinkedLegInfo {
  role: LegRole;
  shipment_id: number;
  side: "origin" | "destination";
  terminal: string;
  terminal_exists: boolean;
  terminal_has_address: boolean;
  up_to_date: boolean;
  editable: boolean;
  /** invoiced | awb | supplier_locked | delivered | inactive | consolidated */
  reason: string | null;
}

interface Enveloped<T> {
  data?: T;
}

function unwrap<T>(raw: unknown): T {
  const r = raw as Enveloped<T> & T;
  return (r?.data ?? r) as T;
}

export const terminalAddressService = {
  async suggest(sigla: string): Promise<TerminalAddressSuggestion> {
    const raw = await http<unknown>("/api_terminals_address_suggest", {
      method: "POST",
      body: { action: "suggest", sigla },
    });
    return unwrap<TerminalAddressSuggestion>(raw);
  },

  async accept(
    sigla: string,
    fields: TerminalAddressFields,
    origin?: { source: "google" | "ai"; place_id?: string },
  ): Promise<void> {
    await http<unknown>("/api_terminals_address_suggest", {
      method: "POST",
      body: {
        action: "accept",
        sigla,
        ...fields,
        ...(origin ? { source: origin.source } : {}),
        ...(origin?.place_id ? { place_id: origin.place_id } : {}),
      },
    });
  },

  async legs(cargoId: number): Promise<LinkedLegInfo[]> {
    const raw = await http<unknown>("/api_cargo_leg_terminal_sync", {
      query: { cargo_id: cargoId },
    });
    return unwrap<{ legs?: LinkedLegInfo[] }>(raw).legs ?? [];
  },

  async syncLeg(cargoId: number, role: LegRole): Promise<void> {
    await http<unknown>("/api_cargo_leg_terminal_sync", {
      method: "POST",
      body: { cargo_id: cargoId, role },
    });
  },
};
