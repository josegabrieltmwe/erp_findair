/**
 * Clave de la Maps JavaScript API para el navegador.
 *
 * `GET /maps_javascript_api_key` (Maps_Javascript_Api_Key_Controller): solo con
 * sesión, y la clave está restringida por referrer en Google Cloud. Se pide una
 * vez y se reutiliza; un fallo no se queda cacheado para poder reintentar.
 */
export type MapsKeyHttp = <T>(url: string) => Promise<T>;

interface MapsKeyResponse {
  api_key?: string;
  success?: boolean;
}

export interface MapsKeyService {
  get(): Promise<string>;
}

export function createMapsKeyService(http: MapsKeyHttp): MapsKeyService {
  let pending: Promise<string> | null = null;
  return {
    get(): Promise<string> {
      if (!pending) {
        pending = http<MapsKeyResponse>("/maps_javascript_api_key")
          .then((res) => String(res?.api_key ?? "").trim())
          .catch((error) => {
            pending = null;
            throw error;
          });
        // Una clave vacía tampoco se cachea: puede configurarse sin recargar.
        void pending.then((key) => {
          if (!key) pending = null;
        }, () => undefined);
      }
      return pending;
    },
  };
}
