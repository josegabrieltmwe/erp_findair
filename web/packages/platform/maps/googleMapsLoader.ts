/**
 * Carga única de la Maps JavaScript API en la SPA (bootstrap oficial de
 * «Dynamic Library Import»). Devuelve el espacio `google.maps` ya listo para
 * `importLibrary(...)`.
 *
 * - Una sola carga por página: si `google.maps.importLibrary` ya existe (otra
 *   pantalla, otro script) se reutiliza; las llamadas concurrentes comparten
 *   la misma promesa.
 * - Una clave rechazada por Google (referrer, API sin habilitar…) avisa por el
 *   callback global `gm_authFailure`: se rechaza con `MapsAuthError` para que
 *   la UI lo explique en vez de dejar un recuadro gris.
 */

export interface GoogleMapsNamespace {
  importLibrary(name: string): Promise<Record<string, unknown>>;
  ControlPosition?: Record<string, unknown>;
}

export class MapsAuthError extends Error {
  constructor() {
    super("Google Maps rejected the API key");
    this.name = "MapsAuthError";
  }
}

type MapsWindow = Window & {
  google?: { maps?: Partial<GoogleMapsNamespace> };
  gm_authFailure?: () => void;
};

let loading: Promise<GoogleMapsNamespace> | null = null;
let authFailed = false;

export function mapsAuthFailed(): boolean {
  return authFailed;
}

function injectBootstrap(key: string): Promise<GoogleMapsNamespace> {
  const w = window as MapsWindow;
  const previous = w.gm_authFailure;
  w.gm_authFailure = () => {
    authFailed = true;
    window.dispatchEvent(new Event("tmwe-google-maps-auth-failure"));
    previous?.();
  };
  return new Promise<GoogleMapsNamespace>((resolve, reject) => {
    const callback = "__tmweMapsReady";
    (window as unknown as Record<string, unknown>)[callback] = () => {
      const maps = (window as MapsWindow).google?.maps;
      if (maps && typeof maps.importLibrary === "function") {
        resolve(maps as GoogleMapsNamespace);
      } else {
        reject(new Error("Google Maps loaded without importLibrary"));
      }
    };
    const script = document.createElement("script");
    const params = new URLSearchParams({
      key,
      v: "weekly",
      loading: "async",
      callback,
    });
    script.src = `https://maps.googleapis.com/maps/api/js?${params.toString()}`;
    script.async = true;
    script.onerror = () => reject(new Error("Google Maps could not load"));
    document.head.append(script);
  });
}

/** Carga Google Maps con la clave dada (la primera vez) y devuelve `google.maps`. */
export function loadGoogleMaps(key: string): Promise<GoogleMapsNamespace> {
  const existing = (window as MapsWindow).google?.maps;
  if (existing && typeof existing.importLibrary === "function") {
    return Promise.resolve(existing as GoogleMapsNamespace);
  }
  if (!key) return Promise.reject(new Error("Missing Google Maps API key"));
  if (!loading) {
    loading = injectBootstrap(key).catch((error) => {
      loading = null; // permite reintentar tras un fallo de red
      throw error;
    });
  }
  return loading;
}

/** Solo tests. */
export function resetGoogleMapsLoaderForTests(): void {
  loading = null;
  authFailed = false;
}
