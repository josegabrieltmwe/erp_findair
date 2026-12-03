/**
 * Google Places REST client para cargo_express.
 *
 * La implementación vive en `@shared/anagrafiche/services/places.service`;
 * aquí solo se enlaza con el http de esta app (ver rubrica.service.ts,
 * mismo motivo: cada app resuelve su basePath desde su propio global).
 */
import { createPlacesService } from "@shared/anagrafiche/services/places.service";
import { http } from "./http";

export type {
  PlaceDetail,
  PlaceSuggestion,
} from "@shared/anagrafiche/services/places.service";

export const placesService = createPlacesService(http);
