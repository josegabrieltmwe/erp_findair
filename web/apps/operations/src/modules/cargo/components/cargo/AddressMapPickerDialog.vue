<template>
  <v-dialog
    :model-value="modelValue"
    fullscreen
    persistent
    transition="dialog-bottom-transition"
    :aria-label="t('cargo.addr.map_title')"
    @update:model-value="emit('update:modelValue', $event)"
    @after-enter="initMap"
    @keydown.esc="close"
  >
    <v-card class="d-flex flex-column h-100" rounded="0">
      <v-toolbar density="comfortable" flat border="b">
        <v-btn
          icon="mdi-close"
          :aria-label="t('cargo.addr.map_close')"
          :title="t('cargo.addr.map_close')"
          @click="close"
        />
        <v-autocomplete
          v-model="searchSel"
          :items="searchItems"
          :loading="searchLoading"
          item-title="title"
          item-value="id"
          return-object
          clearable
          no-filter
          hide-no-data
          hide-details
          density="compact"
          variant="outlined"
          prepend-inner-icon="mdi-magnify"
          :placeholder="t('cargo.addr.map_search')"
          class="mx-2"
          @update:search="onSearch"
          @update:model-value="onSearchPick"
        />
        <v-btn
          icon="mdi-crosshairs-gps"
          :loading="gpsLoading"
          :aria-label="t('cargo.addr.map_use_my_location')"
          :title="t('cargo.addr.map_use_my_location')"
          @click="useMyLocation"
        />
      </v-toolbar>

      <div class="position-relative flex-grow-1">
        <v-alert
          v-if="errorMessage"
          type="warning"
          variant="tonal"
          class="ma-4 address-map-error"
        >
          {{ errorMessage }}
        </v-alert>
        <v-progress-linear
          v-if="mapLoading"
          indeterminate
          class="position-absolute"
          style="top: 0; z-index: 2"
        />
        <div
          v-show="!errorMessage"
          ref="mapEl"
          class="address-map-container w-100 h-100"
        />
        <v-alert
          v-if="notice"
          type="error"
          variant="flat"
          density="compact"
          class="position-absolute address-map-notice"
          style="top: 8px; left: 8px; right: 8px; z-index: 3"
          role="status"
        >
          {{ notice }}
        </v-alert>
      </div>

      <v-sheet
        v-if="pin && !errorMessage"
        border="t"
        class="d-flex align-center ga-3 px-4 py-3"
        role="group"
        :aria-label="t('cargo.addr.map_use_this')"
      >
        <span class="text-body-2 flex-grow-1 address-map-hint">
          {{
            pin.accuracy
              ? t("cargo.addr.map_accuracy", {
                  meters: Math.round(pin.accuracy),
                })
              : t("cargo.addr.map_hint")
          }}
        </span>
        <v-btn
          color="primary"
          prepend-icon="mdi-map-marker-check"
          :loading="confirming"
          class="address-map-confirm"
          @click="confirm"
        >
          {{ t("cargo.addr.map_use_this") }}
        </v-btn>
      </v-sheet>
    </v-card>
  </v-dialog>
</template>

<script setup lang="ts">
/**
 * Selector de dirección en el mapa (Google Maps JS) para los bloques de
 * dirección del ERP.
 *
 * El usuario busca un lugar, pulsa un punto del mapa o usa el GPS del
 * dispositivo; el punto queda marcado con un pin (y el círculo de precisión
 * del GPS) y, al confirmar, se resuelve su dirección con el backend
 * (`api_places_search`: `detail` si es un lugar de Google, `reverse` si es un
 * punto cualquiera) y se emite `select` con el mismo `PlaceDetail` que el
 * buscador de texto, de modo que el formulario lo trata igual.
 *
 * Sin clave, con la clave rechazada o si Google no carga, se explica con un
 * aviso en lugar de dejar un recuadro gris.
 */
import { nextTick, onBeforeUnmount, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import {
  loadGoogleMaps,
  mapsAuthFailed,
  type GoogleMapsNamespace,
} from "@shared/maps/googleMapsLoader";
import { mapsKeyService } from "@cargo/services/mapsKey.service";
import {
  placesService,
  type PlaceDetail,
  type PlaceSuggestion,
} from "@cargo/services/places.service";

interface LatLng {
  lat: number;
  lng: number;
  accuracy?: number;
}
interface MapClickEvent {
  placeId?: string;
  latLng?: { lat(): number; lng(): number };
  stop?: () => void;
}
interface GMap {
  addListener(name: string, cb: (e: MapClickEvent) => void): void;
  panTo(p: LatLng): void;
  setZoom(z: number): void;
  getZoom(): number | undefined;
}
interface GCircle {
  setMap(m: GMap | null): void;
  setCenter(p: LatLng): void;
  setRadius(m: number): void;
}
type CircleCtor = new (o: Record<string, unknown>) => GCircle;

const props = defineProps<{
  modelValue: boolean;
  /** País ISO-2 del formulario: centra el mapa cuando aún no hay punto. */
  country?: string;
}>();
const emit = defineEmits<{
  "update:modelValue": [value: boolean];
  select: [detail: PlaceDetail];
}>();

const { t } = useI18n();

const mapEl = ref<HTMLElement | null>(null);
const mapLoading = ref(false);
const errorMessage = ref("");
const notice = ref("");
const gpsLoading = ref(false);
const confirming = ref(false);
const pin = ref<LatLng | null>(null);

type SearchRow = PlaceSuggestion & { title: string };
const searchSel = ref<SearchRow | null>(null);
const searchItems = ref<SearchRow[]>([]);
const searchLoading = ref(false);

let maps: GoogleMapsNamespace | null = null;
let map: GMap | null = null;
let CircleClass: CircleCtor | null = null;
let dot: GCircle | null = null;
let ring: GCircle | null = null;
let pendingPlaceId: string | null = null;
let pendingDetail: PlaceDetail | null = null;
let searchTimer: ReturnType<typeof setTimeout> | null = null;
let noticeTimer: ReturnType<typeof setTimeout> | undefined;
/** Número de la última apertura: respuestas tardías de una anterior se ignoran. */
let session = 0;
const PIN_DOT_PX = 7;

const DEFAULT_CENTERS: Record<string, LatLng> = {
  IT: { lat: 42.5, lng: 12.5 },
  ES: { lat: 40.4168, lng: -3.7038 },
  FR: { lat: 46.6, lng: 2.4 },
  DE: { lat: 51.1, lng: 10.4 },
  PT: { lat: 39.5, lng: -8 },
  NL: { lat: 52.2, lng: 5.3 },
  GB: { lat: 54, lng: -2 },
  US: { lat: 39.8, lng: -98.6 },
};

function defaultCenter(): LatLng {
  return (
    DEFAULT_CENTERS[String(props.country ?? "").toUpperCase()] ??
    DEFAULT_CENTERS.IT
  );
}

function showNotice(message: string): void {
  notice.value = message;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => (notice.value = ""), 4500);
}

function unavailableMessage(): string {
  return mapsAuthFailed()
    ? t("cargo.addr.map_auth_error")
    : t("cargo.addr.map_load_error");
}

function onAuthFailure(): void {
  errorMessage.value = t("cargo.addr.map_auth_error");
}

async function initMap(): Promise<void> {
  const mine = ++session;
  errorMessage.value = "";
  mapLoading.value = true;
  try {
    const key = await mapsKeyService.get();
    if (!key) {
      errorMessage.value = t("cargo.addr.map_no_key");
      return;
    }
    maps = await loadGoogleMaps(key);
    const lib = (await maps.importLibrary("maps")) as {
      Map: new (el: HTMLElement, o: Record<string, unknown>) => GMap;
      Circle: CircleCtor;
    };
    await nextTick();
    if (mine !== session || !props.modelValue || !mapEl.value) return;
    CircleClass = lib.Circle;
    map = new lib.Map(mapEl.value, {
      center: defaultCenter(),
      zoom: 6,
      gestureHandling: "greedy",
      streetViewControl: false,
      fullscreenControl: false,
      mapTypeControl: false,
    });
    map.addListener("click", onMapClick);
    map.addListener("zoom_changed", refreshDot);
  } catch (error) {
    if (mine !== session) return;
    console.error("[AddressMapPickerDialog] map init failed", error);
    errorMessage.value = unavailableMessage();
  } finally {
    if (mine === session) mapLoading.value = false;
  }
}

function dotRadius(p: LatLng): number {
  const zoom = map?.getZoom() ?? 15;
  return (
    (PIN_DOT_PX * 156543.03392 * Math.cos((p.lat * Math.PI) / 180)) /
    Math.pow(2, zoom)
  );
}

function refreshDot(): void {
  if (dot && pin.value) dot.setRadius(dotRadius(pin.value));
}

function clearPin(): void {
  dot?.setMap(null);
  ring?.setMap(null);
  dot = null;
  ring = null;
  pin.value = null;
  pendingPlaceId = null;
  pendingDetail = null;
}

/** Pin con Circle (no depende de un Map ID, a diferencia de AdvancedMarker). */
function setPin(
  p: LatLng,
  placeId: string | null = null,
  detail: PlaceDetail | null = null,
): void {
  pin.value = { lat: p.lat, lng: p.lng, accuracy: p.accuracy };
  pendingPlaceId = placeId;
  pendingDetail = detail;
  if (!map || !CircleClass) return;
  const color = "#1a73e8";
  if (!ring || !dot) {
    ring = new CircleClass({
      map,
      center: p,
      radius: 0,
      strokeColor: color,
      strokeOpacity: 0.4,
      strokeWeight: 1,
      fillColor: color,
      fillOpacity: 0.12,
      clickable: false,
    });
    dot = new CircleClass({
      map,
      center: p,
      radius: dotRadius(p),
      strokeColor: "#ffffff",
      strokeOpacity: 1,
      strokeWeight: 2,
      fillColor: color,
      fillOpacity: 1,
      clickable: false,
      zIndex: 2,
    });
  }
  dot.setCenter(p);
  dot.setRadius(dotRadius(p));
  ring.setCenter(p);
  ring.setRadius(p.accuracy ?? 0);
}

function onMapClick(e: MapClickEvent): void {
  if (!e.latLng) return;
  // Sin esto Google abre su propia ficha del lugar, que aquí no se usa.
  e.stop?.();
  setPin({ lat: e.latLng.lat(), lng: e.latLng.lng() }, e.placeId ?? null);
}

function zoomForAccuracy(accuracy?: number): number {
  if (!accuracy) return 16;
  if (accuracy > 5000) return 12;
  if (accuracy > 1000) return 14;
  if (accuracy > 500) return 16;
  return 18;
}

function useMyLocation(): void {
  if (!navigator.geolocation) {
    showNotice(t("cargo.addr.geo_unsupported"));
    return;
  }
  gpsLoading.value = true;
  navigator.geolocation.getCurrentPosition(
    (position) => {
      gpsLoading.value = false;
      if (!props.modelValue) return;
      const here = {
        lat: position.coords.latitude,
        lng: position.coords.longitude,
        accuracy: position.coords.accuracy,
      };
      map?.panTo(here);
      map?.setZoom(zoomForAccuracy(here.accuracy));
      setPin(here);
    },
    (error) => {
      gpsLoading.value = false;
      const messages: Record<number, string> = {
        1: t("cargo.addr.geo_denied"),
        2: t("cargo.addr.geo_unavailable"),
        3: t("cargo.addr.geo_timeout"),
      };
      showNotice(messages[error.code] ?? t("cargo.addr.geo_unavailable"));
    },
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
  );
}

function onSearch(text: string | null): void {
  if (searchTimer) clearTimeout(searchTimer);
  const q = (text ?? "").trim();
  if (q.length < 3) {
    searchItems.value = [];
    return;
  }
  searchTimer = setTimeout(async () => {
    searchLoading.value = true;
    try {
      const rows = await placesService.autocomplete(q);
      searchItems.value = rows.map((r) => ({
        ...r,
        title: [r.displayName?.text, r.secondaryText ?? r.formattedAddress]
          .filter(Boolean)
          .join(" · "),
      }));
    } catch {
      searchItems.value = [];
    } finally {
      searchLoading.value = false;
    }
  }, 300);
}

async function onSearchPick(row: SearchRow | null): Promise<void> {
  if (!row) return;
  searchSel.value = null;
  const mine = session;
  try {
    const detail = await placesService.detail(row.id);
    if (mine !== session || !props.modelValue) return;
    const loc = detail?.location;
    if (!detail || !loc) {
      showNotice(t("cargo.addr.map_reverse_error"));
      return;
    }
    map?.panTo({ lat: loc.lat, lng: loc.lng });
    map?.setZoom(17);
    setPin({ lat: loc.lat, lng: loc.lng }, row.id, detail);
  } catch {
    showNotice(t("cargo.addr.map_reverse_error"));
  }
}

async function confirm(): Promise<void> {
  const point = pin.value;
  if (!point || confirming.value) return;
  confirming.value = true;
  const mine = session;
  try {
    const detail =
      pendingDetail ??
      (pendingPlaceId
        ? await placesService.detail(pendingPlaceId)
        : await placesService.reverse(point.lat, point.lng));
    if (mine !== session || !props.modelValue) return;
    if (!detail) {
      showNotice(t("cargo.addr.map_reverse_error"));
      return;
    }
    emit("select", {
      ...detail,
      location: detail.location ?? { lat: point.lat, lng: point.lng },
    });
    close();
  } catch {
    showNotice(t("cargo.addr.map_reverse_error"));
  } finally {
    confirming.value = false;
  }
}

function close(): void {
  emit("update:modelValue", false);
}

watch(
  () => props.modelValue,
  (open) => {
    if (open) {
      window.addEventListener("tmwe-google-maps-auth-failure", onAuthFailure);
    } else {
      session++; // invalida respuestas en vuelo
      window.removeEventListener(
        "tmwe-google-maps-auth-failure",
        onAuthFailure,
      );
      clearPin();
      // El contenido del diálogo se destruye al cerrar: el mapa viejo ya no tiene contenedor.
      map = null;
      notice.value = "";
      gpsLoading.value = false;
    }
  },
  { immediate: true },
);

onBeforeUnmount(() => {
  session++;
  window.removeEventListener("tmwe-google-maps-auth-failure", onAuthFailure);
  if (searchTimer) clearTimeout(searchTimer);
  clearTimeout(noticeTimer);
  clearPin();
});
</script>
