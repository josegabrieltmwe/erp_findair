/**
 * Clave de la Maps JavaScript API (GET /maps_javascript_api_key) con el http
 * de esta app. La implementación vive en `@shared/maps/mapsKey.service`.
 */
import { createMapsKeyService } from "@shared/maps/mapsKey.service";
import { http } from "./http";

export const mapsKeyService = createMapsKeyService(<T>(url: string) =>
  http<T>(url),
);
