/**
 * Google Places REST client — wraps `Place_Search_Controller`
 * (`GET /api_places_search`) del backend. Mismo endpoint que ya usa
 * `findair` (vía `api-client/Place_Search.php`) para su buscador de
 * direcciones de la barra superior; aquí se habla con él directamente desde
 * la SPA (BFF con Bearer), sin el proxy legacy de findair.
 *
 * Shared por cargo y shipment, igual que rubrica.service — cada app inyecta
 * su propio http (basePath distinto por app).
 */

export type PlacesHttp = <T>(
  url: string,
  options: { query: Record<string, unknown> },
) => Promise<T>;

/** Sugerencia de autocompletado — forma ya normalizada por el backend. */
export interface PlaceSuggestion {
  id: string;
  displayName?: { text: string; languageCode?: string };
  formattedAddress?: string;
  secondaryText?: string;
  types?: string[];
}

/** Solo los campos que el picker necesita para rellenar un formulario de dirección. */
export interface PlaceDetail {
  address: string;
  cap: string;
  city: { long_name: string; short_name: string } | false;
  prov: { long_name: string; short_name: string } | false;
  country: { long_name: string; short_name: string } | [];
  /** Coordenadas del punto (el backend las devuelve en `detail` y `reverse`). */
  location?: { lat: number; lng: number };
  place_id?: string;
}

interface AutocompleteResponse {
  places?: PlaceSuggestion[];
  success?: boolean;
}

export interface PlacesService {
  autocomplete(input: string, language?: string): Promise<PlaceSuggestion[]>;
  detail(placeId: string, language?: string): Promise<PlaceDetail | null>;
  /**
   * GET /api_places_search?op=reverse — dirección postal más cercana a unas
   * coordenadas (GPS o pin del mapa), con la misma forma que `detail`. `null`
   * si el backend no encuentra dirección en ese punto.
   */
  reverse(
    lat: number,
    lng: number,
    language?: string,
  ): Promise<PlaceDetail | null>;
}

export function createPlacesService(http: PlacesHttp): PlacesService {
  return {
    /** GET /api_places_search?op=autocomplete — $2.83/1000, con fallback a text search en el backend. */
    async autocomplete(
      input: string,
      language?: string,
    ): Promise<PlaceSuggestion[]> {
      const res = await http<AutocompleteResponse>("/api_places_search", {
        query: { op: "autocomplete", input, ...(language ? { language } : {}) },
      });
      return Array.isArray(res?.places) ? res.places : [];
    },

    /** GET /api_places_search?op=detail — país/ciudad/provincia/CAP ya resueltos por el backend. */
    async detail(
      placeId: string,
      language?: string,
    ): Promise<PlaceDetail | null> {
      const res = await http<PlaceDetail>("/api_places_search", {
        query: {
          op: "detail",
          place_id: placeId,
          ...(language ? { language } : {}),
        },
      });
      return res ?? null;
    },

    async reverse(
      lat: number,
      lng: number,
      language?: string,
    ): Promise<PlaceDetail | null> {
      const res = await http<PlaceDetail & { error?: boolean }>(
        "/api_places_search",
        {
          query: {
            op: "reverse",
            lat,
            lng,
            ...(language ? { language } : {}),
          },
        },
      );
      // El backend responde 200 con {error:true, code} cuando no hay dirección.
      return res && !res.error ? res : null;
    },
  };
}
