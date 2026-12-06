<template>
  <component
    :is="embedded ? 'div' : 'v-card'"
    v-bind="embedded ? {} : { border: true, rounded: 'lg', class: 'h-100' }"
  >
    <v-card-title
      class="d-flex align-center text-subtitle-2 font-weight-medium px-4 py-3"
      :class="{ 'px-0 pt-0': embedded }"
    >
      <!-- Título/icono se ocultan en modo embedded: el modal ya los muestra en
           su cabecera (evita duplicar la info y desperdiciar espacio). Los
           chips y botones de acción SÍ se conservan. -->
      <template v-if="!embedded">
        <v-icon :icon="icon" size="18" class="me-2" />
        {{ title }}
      </template>
      <!-- Origen heredado de la sede del cliente -->
      <v-chip
        v-if="isSedePickup"
        color="primary"
        size="small"
        variant="tonal"
        class="ms-2"
        prepend-icon="mdi-office-building-marker"
      >
        {{ t("cargo.addr.from_sede") }}
      </v-chip>
      <v-spacer />
      <v-chip
        v-if="isRemote === 'S' && !isSedePickup"
        color="warning"
        size="small"
        variant="tonal"
        prepend-icon="mdi-map-marker-radius"
      >
        {{ t("cargo.addr.remote") }}
      </v-chip>
      <!-- Presa: alternar entre sede y dirección propia -->
      <v-btn
        v-if="isSedePickup"
        size="small"
        variant="tonal"
        class="ms-2"
        prepend-icon="mdi-map-marker-plus-outline"
        :disabled="isAddressLocked"
        @click="switchToCustom"
      >
        {{ t("cargo.addr.use_other_address") }}
      </v-btn>
      <v-btn
        v-else-if="canReturnToSede"
        size="small"
        variant="tonal"
        class="ms-2"
        prepend-icon="mdi-office-building-marker"
        :loading="store.saving"
        :disabled="isAddressLocked"
        @click="switchToSede"
      >
        {{ t("cargo.addr.use_sede_address") }}
      </v-btn>
    </v-card-title>
    <v-divider v-if="!embedded" />

    <!--
      Vista solo-lectura de la sede. Paridad spedyc_form.php:65-71: además de la
      dirección, el legacy muestra los datos de recogida (presa fissa, hora,
      límite y email de la sede).
    -->
    <v-card-text v-if="isSedePickup">
      <div class="text-body-2">
        <div class="font-weight-medium">{{ sede?.label || "—" }}</div>
        <div>{{ sede?.indirizzo || "—" }}</div>
        <div>
          {{ [sede?.cap, sede?.citta, sede?.prov].filter(Boolean).join(" ") }}
          <span v-if="sede?.id_paese_iso">· {{ sede.id_paese_iso }}</span>
        </div>
      </div>

      <v-divider class="my-3" />

      <div class="d-flex flex-wrap ga-4 text-body-2">
        <div>
          <div class="text-caption text-medium-emphasis">
            {{ t("cargo.addr.presa_fissa") }}
          </div>
          <div>
            {{ sede?.presa_fissa === "S" ? t("common.yes") : t("common.no") }}
          </div>
        </div>
        <div v-if="sede?.presa_ora">
          <div class="text-caption text-medium-emphasis">
            {{ t("cargo.addr.presa_ora") }}
          </div>
          <div>{{ sede.presa_ora }}</div>
        </div>
        <div v-if="sede?.presa_limite">
          <div class="text-caption text-medium-emphasis">
            {{ t("cargo.addr.presa_limite") }}
          </div>
          <div>{{ sede.presa_limite }}</div>
        </div>
        <div v-if="sede?.mail">
          <div class="text-caption text-medium-emphasis">
            {{ t("cargo.addr.email") }}
          </div>
          <div>{{ sede.mail }}</div>
        </div>
      </div>

      <p class="text-caption text-medium-emphasis mt-3 mb-0">
        {{ t("cargo.addr.from_sede_hint") }}
      </p>
    </v-card-text>

    <v-card-text v-else>
      <!-- Picker rubrica/Google — paridad legacy `anagr_cerca_*` de
           spedyc_form (L489 destino, L517 presa, L541 agenzia doganale),
           más el buscador de Google Places que ya tiene findair
           (SearchPlaceComponent) para no depender solo de la libreta. -->
      <v-autocomplete
        v-model="pickerSel"
        v-model:menu="pickerMenuOpen"
        :items="pickerItems"
        :loading="pickerLoading"
        item-title="name"
        :item-value="pickerKey"
        return-object
        clearable
        density="compact"
        variant="outlined"
        no-filter
        hide-no-data
        hide-details
        :placeholder="
          searchFromPlace
            ? t('cargo.addr.search_google')
            : t('cargo.addr.search_rubrica')
        "
        :prepend-inner-icon="
          searchFromPlace ? 'mdi-google-maps' : 'mdi-account-search'
        "
        class="mb-4"
        :disabled="isReadonly"
        :menu-props="{ maxHeight: 340 }"
        @update:search="onPickerSearch"
        @update:model-value="onPickerPick"
        @focus="onPickerFocus"
      >
        <template #append-inner>
          <!-- Elegir la dirección en el mapa (buscar, tocar un punto o GPS). -->
          <v-btn
            icon
            size="small"
            variant="text"
            density="compact"
            class="address-map-open"
            :disabled="isReadonly"
            :title="t('cargo.addr.map_open')"
            :aria-label="t('cargo.addr.map_open')"
            @click.stop="mapOpen = true"
          >
            <v-icon icon="mdi-map-marker-radius-outline" size="18" />
          </v-btn>
          <!-- El icono muestra el origen ACTIVO (igual que
               SearchSourceSelectorComponent en findair), no el destino al
               que cambiaría: pin de Google mientras se busca en Google,
               libreta mientras se busca en la rúbrica. -->
          <v-btn
            icon
            size="small"
            variant="text"
            density="compact"
            :disabled="isReadonly"
            :title="
              searchFromPlace
                ? t('cargo.addr.source_google')
                : t('cargo.addr.source_book')
            "
            @click.stop="toggleSource"
          >
            <v-icon
              :icon="searchFromPlace ? 'mdi-google-maps' : 'mdi-book-account-outline'"
              size="18"
            />
          </v-btn>
        </template>
        <template #item="{ props: itemProps, item }">
          <v-list-item v-bind="itemProps">
            <template #title>
              <span class="font-weight-medium">{{ item.raw.name }}</span>
              <v-icon
                v-if="item.raw.preferred === 'S'"
                icon="mdi-star"
                size="13"
                color="amber-darken-2"
                class="ms-1"
              />
            </template>
            <template #subtitle>
              <span class="text-caption">
                {{
                  [
                    item.raw.adress,
                    item.raw.cap,
                    item.raw.city,
                    item.raw.country,
                  ]
                    .filter(Boolean)
                    .join(" · ")
                }}
              </span>
            </template>
          </v-list-item>
        </template>
      </v-autocomplete>
      <AddressMapPickerDialog
        v-model="mapOpen"
        :country="String(local.id_paese_iso ?? '')"
        @select="onMapSelect"
      />
      <!-- Fuera del menú: con `hide-no-data` el desplegable no puede decirlo. -->
      <p
        v-if="pickerStatus"
        class="text-caption mt-n3 mb-3"
        :class="pickerError ? 'text-error' : 'text-medium-emphasis'"
        role="status"
      >
        {{ pickerStatus }}
      </p>

      <!-- Anagrafica: chi (paese, ragione sociale) -->
      <FormSection
        :title="t('cargo.addr.section_anagrafica')"
        icon="mdi-account-box-outline"
        flat
      >
        <v-row dense>
          <v-col cols="12" md="3">
            <CmCountrySelect
              :model-value="local.id_paese_iso"
              :label="t('cargo.addr.country_iso')"
              :disabled="isReadonly"
              @update:model-value="onCountryChange"
            />
          </v-col>
          <v-col cols="12" md="9">
            <v-text-field
              v-model="local.nome"
              :label="t('cargo.addr.name_company')"
              :readonly="isReadonly"
              density="compact"
            />
          </v-col>
        </v-row>
      </FormSection>

      <!-- Indirizzo: dove (via, CAP, città, provincia) -->
      <FormSection
        :title="t('cargo.addr.section_indirizzo')"
        icon="mdi-map-marker-outline"
        flat
      >
        <v-row dense>
          <v-col cols="12">
            <v-text-field
              v-model="local.adress"
              :label="t('cargo.addr.address')"
              :readonly="isReadonly"
              density="compact"
            />
          </v-col>
          <v-col cols="12" md="3">
            <v-text-field
              v-model="local.cap"
              :label="t('cargo.addr.cap_zip')"
              :readonly="isReadonly"
              :loading="capLoading"
              density="compact"
              @blur="onCapBlur"
            />
          </v-col>
          <v-col cols="12" :md="showAirport ? 6 : 6">
            <v-combobox
              v-model="local.citta"
              :items="citySuggestions"
              :label="t('cargo.addr.city')"
              :readonly="isReadonly"
              hide-no-data
              auto-select-first
              density="compact"
              @update:model-value="onCityChange"
            />
          </v-col>
          <v-col cols="12" md="3">
            <CmProvinciaSelect
              v-model="local.prov"
              :country="String(local.id_paese_iso ?? '')"
              mode="auto"
              :disabled="isReadonly"
              :label="t('cargo.addr.province_state')"
              density="compact"
            />
          </v-col>
          <!--
            Terminal (columna dhl_airport). En cargo NO es el "aeropuerto más
            cercano" del courier: es un terminal elegido por país
            (cargo_terminals), por eso variant="terminal" y ningún lookup
            derivado del CAP. El legacy spedyc_form no renderiza dhl_airport en
            los bloques de dirección — se conserva aquí porque la SPA ya lo
            venía guardando y la columna es común a express y cargo.
          -->
          <v-col v-if="showAirport" cols="12" md="4">
            <CmAddressAirport
              v-model="airportModel"
              variant="terminal"
              :country="String(local.id_paese_iso ?? '')"
              :label="t('cargo.addr.airport_iata')"
              :placeholder="t('common.select')"
              :disabled="isReadonly"
            />
          </v-col>
        </v-row>
      </FormSection>

      <!-- Contatti: attenzione, telefono, cellulare, email -->
      <FormSection
        :title="t('cargo.addr.section_contatti')"
        icon="mdi-card-account-phone-outline"
        flat
        last
      >
        <v-row dense>
          <v-col cols="12">
            <v-text-field
              v-model="local.attenzione"
              :label="t('cargo.addr.attention_name')"
              :readonly="isReadonly"
              density="compact"
              prepend-inner-icon="mdi-account-outline"
            />
          </v-col>
          <v-col cols="12" :md="showCell ? 4 : 6">
            <v-text-field
              v-model="local.tel"
              :label="t('cargo.addr.phone')"
              :readonly="isReadonly"
              density="compact"
              prepend-inner-icon="mdi-phone-outline"
            />
          </v-col>
          <!--
            `cell` NO existe en el bloque de destino, ni en cargo ni en courier:
            el legacy solo lo pinta en presa (_x2, spedyc_form L512) y en
            agenzia doganale (_x4, L538). Mismo criterio que
            ShipmentAddressBlock, que lo condiciona a tipo === 'P'.
          -->
          <v-col v-if="showCell" cols="12" md="4">
            <v-text-field
              v-model="local.cell"
              :label="t('cargo.addr.cell')"
              :readonly="isReadonly"
              density="compact"
              prepend-inner-icon="mdi-cellphone"
            />
          </v-col>
          <v-col cols="12" :md="showCell ? 4 : 6">
            <v-text-field
              v-model="local.mail"
              :label="t('cargo.addr.email')"
              :readonly="isReadonly"
              density="compact"
              prepend-inner-icon="mdi-email-outline"
            />
          </v-col>
        </v-row>
      </FormSection>

      <!-- Historical delivery stats for the destination route (legacy
           spedy_form_ajax_stats.php). Destination only. -->
      <RouteStatsPanel
        v-if="tipo === 'D'"
        :country="String(local.id_paese_iso ?? '')"
        :cap="String(local.cap ?? '')"
        :city="String(local.citta ?? '')"
        class="mt-3"
      />
    </v-card-text>
  </component>
</template>

<script setup lang="ts">
import { ref, watch, computed } from "vue";
import { useI18n } from "vue-i18n";
import { storeToRefs } from "pinia";
import { useCargoStore } from "@cargo/stores/cargo.store";
import { useCargoState } from "@cargo/composables/useCargoState";
import { useRemoteAreaCheck } from "@cargo/composables/useRemoteAreaCheck";
import { geoService } from "@cargo/services/geo.service";
import { toOneLine } from "@shared/utils/html";
import { latestOnly } from "@shared/utils/latestOnly";
import { pickedAddress } from "@cargo/composables/addressPick";
import {
  rubricaService,
  type RubricaRow,
} from "@cargo/services/rubrica.service";
import {
  placesService,
  type PlaceDetail,
  type PlaceSuggestion,
} from "@cargo/services/places.service";
import RouteStatsPanel from "@cargo/components/cargo/RouteStatsPanel.vue";
import FormSection from "@shared/ui/FormSection.vue";
import CmProvinciaSelect from "@shared/anagrafiche/components/CmProvinciaSelect.vue";
import CmCountrySelect from "@shared/anagrafiche/components/CmCountrySelect.vue";
import CmAddressAirport from "@shared/anagrafiche/components/CmAddressAirport.vue";
import AddressMapPickerDialog from "@cargo/components/cargo/AddressMapPickerDialog.vue";
import type {
  CargoAddress,
  CargoAddressTipo,
} from "@cargo/services/cargo.service";

const props = defineProps<{
  tipo: CargoAddressTipo;
  title: string;
  icon: string;
  /** Dentro de un modal (que ya muestra título/icono): oculta el header
      redundante y el marco de card para integrarse sin duplicar. */
  embedded?: boolean;
}>();

const { t } = useI18n();
const store = useCargoStore();
const { cargo, destination, pickup, agency, handler, sede, usesSedeAddress } =
  storeToRefs(store);
const { readonly: ro, isAddressLocked } = useCargoState(cargo);
const { remote: isRemote, check } = useRemoteAreaCheck();

// ─── Modo sede (solo presa) ──────────────────────────────────
// Cargo no tiene `presa_tipo`: el origen es la sede cuando NO hay fila de
// presa activa (spedyc_form.php:74). `customMode` deja salir de esa vista
// para teclear una dirección propia sin persistir nada todavía.
const customMode = ref(false);
const isSedePickup = computed(
  () =>
    props.tipo === "P" &&
    usesSedeAddress.value &&
    sede.value !== null &&
    !customMode.value,
);
/** Volver a la sede solo tiene sentido si el cargo tiene una asociada. */
const canReturnToSede = computed(
  () => props.tipo === "P" && sede.value !== null && !usesSedeAddress.value,
);

const isReadonly = computed(() => isAddressLocked.value || ro("id_cliente"));

// ─── Variación por tipo (paridad spedyc_form) ────────────────
// El legacy no pinta los mismos campos en los tres bloques:
//   _x1 destino  → sin cell
//   _x2 presa    → con cell
//   _x4 agenzia  → con cell
// El handler ('H') no tiene bloque de dirección en el legacy (se elige por
// desplegable handler_id/handler_id_sede), pero la SPA sí lo edita como
// dirección; se le da el mismo trato que a la agenzia.
const showCell = computed(() => props.tipo !== "D");
// El terminal solo tiene sentido en los extremos de la ruta (destino/presa);
// una agenzia doganale o un handler no son un terminal de vuelo.
const showAirport = computed(() => props.tipo === "D" || props.tipo === "P");

const local = ref<Partial<CargoAddress>>({
  id_paese_iso: "",
  nome: "",
  adress: "",
  cap: "",
  citta: "",
  prov: "",
  dhl_airport: "",
  attenzione: "",
  tel: "",
  cell: "",
  mail: "",
});
const citySuggestions = ref<string[]>([]);
const capLoading = ref(false);

// Airport binding: the legacy stores "0" (or empty) for "no airport"; the
// terminal select needs a null to show its placeholder. Normalize "0"/"" ↔ null.
// (CmAddressAirport also normalizes for render; this side owns markDirty.)
const airportModel = computed<string | null>({
  get: () => {
    const a = String(local.value.dhl_airport ?? "");
    return a === "" || a === "0" ? null : a;
  },
  set: (v: string | null) => {
    local.value.dhl_airport = v ?? "";
    markDirty();
  },
});

const sourceAddress = computed<CargoAddress | null>(() => {
  switch (props.tipo) {
    case "D":
      return destination.value;
    case "P":
      return pickup.value;
    case "A":
      return agency.value;
    case "H":
      return handler.value;
  }
  return null;
});

watch(
  sourceAddress,
  (a) => {
    local.value = a
      ? {
          id: a.id,
          id_paese_iso: a.id_paese_iso ?? "",
          nome: a.nome ?? "",
          adress: a.adress ?? "",
          cap: a.cap ?? "",
          citta: a.citta ?? "",
          prov: a.prov ?? "",
          dhl_airport:
            a.dhl_airport && a.dhl_airport !== "0" ? a.dhl_airport : "",
          attenzione: a.attenzione ?? "",
          tel: a.tel ?? "",
          cell: a.cell ?? "",
          mail: a.mail ?? "",
        }
      : {
          id_paese_iso: "",
          nome: "",
          adress: "",
          cap: "",
          citta: "",
          prov: "",
          dhl_airport: "",
          attenzione: "",
          tel: "",
          cell: "",
          mail: "",
        };
    // Reset dirty: the buffer now mirrors the store, nothing pending.
    dirty.value = false;
    // Si el backend ya devuelve una fila de presa, el origen dejó de heredarse
    // de la sede: el modo local sobra.
    if (a) customMode.value = false;
    // CmAddressAirport (variant terminal) loads its own options from
    // cargo_terminals by country; no local seeding needed.
  },
  { immediate: true, deep: true },
);

async function lookupCap(): Promise<void> {
  const country = String(local.value.id_paese_iso ?? "").toUpperCase();
  const cap = String(local.value.cap ?? "").trim();
  if (!country || cap.length < 3) return;
  capLoading.value = true;
  try {
    const r = await geoService.lookupCap({ country, cap });
    citySuggestions.value = r.cities ?? [];
    // Legacy checkCapExe deriva SIEMPRE la provincia del CAP (sobrescribe lo
    // previo). Respetamos el valor anterior solo si el lookup no la resuelve.
    if (r.prov_short) {
      local.value.prov = String(r.prov_short);
    }
    // CAP con una única ciudad → autocompletar (legacy fija la ciudad cuando la
    // lista trae 1 sola; con varias, ofrece el combobox = citySuggestions).
    if ((r.cities?.length ?? 0) === 1 && r.cities[0]) {
      local.value.citta = r.cities[0];
    }
    // Nota: en cargo el aeropuerto NO se deriva del CAP. A diferencia del
    // courier (dhl_airport = aeropuerto más cercano), el cargo usa un TERMINAL
    // por país (cargo_terminals, legacy terminal_dest/terminal_part), que el
    // usuario elige en CmAddressAirport variant="terminal".
  } finally {
    capLoading.value = false;
  }
}

// Edit-in-buffer: typing no longer persists. The parent address modal calls
// save() from its "Salva" button; closing without saving discards the buffer.
const dirty = ref(false);
function markDirty(): void {
  dirty.value = true;
}

/** Persist the buffered address. Returns false on failure. */
async function save(): Promise<boolean> {
  if (isReadonly.value) return true;
  // En modo sede no hay nada que guardar: la ausencia de fila ES el estado.
  if (isSedePickup.value) return true;
  const ok = await store.saveAddress(props.tipo, local.value);
  if (ok) {
    dirty.value = false;
    // Guardar una presa propia crea la fila 'P': el backend ya no la considera
    // heredada de la sede, así que salimos del modo local.
    customMode.value = false;
  }
  return ok;
}

// -- Origen sede ↔ dirección propia (solo presa) ---------------------------

/**
 * "Usa otra dirección": vacía los campos y habilita la edición. No persiste
 * nada hasta pulsar "Salva" — es entonces cuando se crea la fila 'P' y el
 * origen deja de heredarse de la sede.
 */
function switchToCustom(): void {
  local.value = {
    id_paese_iso: "",
    nome: "",
    adress: "",
    cap: "",
    citta: "",
    prov: "",
    dhl_airport: "",
    attenzione: "",
    tel: "",
    cell: "",
    mail: "",
  };
  citySuggestions.value = [];
  customMode.value = true;
  dirty.value = true;
}

/**
 * "Usa la dirección de la sede": el backend archiva la fila 'P' y el origen
 * vuelve a heredarse de sedi_interne. Recarga las direcciones.
 */
async function switchToSede(): Promise<void> {
  customMode.value = false;
  await store.useSedeAsOrigin();
}

defineExpose({ save, dirty });

async function onCapBlur(): Promise<void> {
  markDirty();
  const country = String(local.value.id_paese_iso ?? "").toUpperCase();
  const cap = local.value.cap ?? "";
  if (country && cap) {
    // Lookups only (CAP→city + remote-area). Persistence happens on "Salva".
    await Promise.all([
      lookupCap(),
      check(
        country,
        String(cap),
        String(local.value.citta ?? ""),
        props.tipo === "D" ? "x1" : "x2",
      ),
    ]);
  }
}

async function onCityChange(): Promise<void> {
  markDirty();
  const country = String(local.value.id_paese_iso ?? "").toUpperCase();
  if (!country) return;
  await check(
    country,
    String(local.value.cap ?? ""),
    String(local.value.citta ?? ""),
    props.tipo === "D" ? "x1" : "x2",
  );
}

/**
 * Country change — mirrors the legacy `checkStati`. Changing the country
 * invalidates the CAP-derived fields (cap, città, provincia) and the airport
 * (terminal por país); clear them so stale values are not persisted.
 * CmProvinciaSelect and CmAddressAirport regenerate their options from the new
 * country (both watch `country`).
 */
function onCountryChange(v: string | null): void {
  const next = (v ?? "").toUpperCase();
  const prev = String(local.value.id_paese_iso ?? "").toUpperCase();
  local.value.id_paese_iso = v ?? "";
  if (next === prev) return;
  local.value.cap = "";
  local.value.citta = "";
  local.value.prov = "";
  local.value.dhl_airport = "";
  citySuggestions.value = [];
  markDirty();
}

// ─── Picker rubrica / Google Places ──────────────────────────
// Debounced full-text search, contra la rúbrica (Rubrica_Search_Controller)
// o contra Google (Place_Search_Controller, igual que el SearchPlaceComponent
// de findair) según `searchFromPlace`. Selecting a row fills the buffer; the
// user still confirms with "Salva".
type PlacePickerRow = {
  name: string;
  adress: string;
  cap: string;
  city: string;
  country: string;
  place_id: string;
  // Nunca presente — solo para que la plantilla pueda leer `item.raw.preferred`
  // sin un guard extra en el union con RubricaRow.
  preferred?: never;
};
type PickerRow = RubricaRow | PlacePickerRow;

const searchFromPlace = ref(false);
const pickerSel = ref<PickerRow | null>(null);
const pickerItems = ref<PickerRow[]>([]);
const pickerLoading = ref(false);
const pickerMenuOpen = ref(false);
let pickerTimer: ReturnType<typeof setTimeout> | null = null;
/**
 * Última (origen, texto) ya resuelta. Vuetify reemite `update:search` con el
 * mismo texto en varios casos que no son "el usuario escribió algo nuevo"
 * (al abrir el menú, al perder/recuperar el foco al togglear origen…): sin
 * este guard cada reemisión repetía la misma petición a `rubrica_search`
 * (vista en Network: mismo body una y otra vez).
 */
let lastQuery: { google: boolean; text: string } | null = null;
/** Descarta respuestas que llegan después de una búsqueda más reciente. */
const startSearch = latestOnly();
const pickerText = ref("");
const pickerError = ref(false);
const pickerStatus = computed(() => {
  if (pickerLoading.value) return "";
  if (pickerError.value) return t("cargo.addr.search_error");
  const searched =
    pickerText.value !== "" &&
    lastQuery?.text === pickerText.value &&
    lastQuery.google === searchFromPlace.value;
  return searched && pickerItems.value.length === 0
    ? t("cargo.addr.search_no_results")
    : "";
});

/**
 * Clave única por fila. Sin ella Vuetify usa `value` (que no existe), todas
 * comparten clave y al cambiar los resultados quedan filas viejas pintadas.
 */
function pickerKey(row: PickerRow): string {
  return "place_id" in row ? `g${row.place_id}` : `r${row.id}`;
}

function isPlaceRow(row: PickerRow): row is PlacePickerRow {
  return "place_id" in row;
}

/** Mapea una sugerencia de Google (sin dirección resuelta aún) a fila de la lista. */
function toPlaceRow(s: PlaceSuggestion): PlacePickerRow {
  return {
    name: s.displayName?.text || s.formattedAddress || "",
    adress: s.secondaryText || s.formattedAddress || "",
    cap: "",
    city: "",
    country: "",
    place_id: s.id,
  };
}

/**
 * `hide-no-data` (en la plantilla) es lo que de verdad evita el dropdown
 * vacío: el código fuente de VAutocomplete abre el menú en CUALQUIER
 * mousedown dentro del campo (`onMousedownControl`) — incluido el botón de
 * origen, que vive dentro de esa misma área, y el mousedown llega ANTES que
 * su propio `click` — mostrando lo que haya en `pickerItems` en ese
 * instante (vacío, o del origen anterior). Con `hide-no-data`, Vuetify se
 * niega a abrir el menú mientras `pickerItems` esté vacío (su propio
 * `menuDisabled`), y en cuanto llegan resultados lo abre solo (su propio
 * `watch(items, …)`) SI el campo sigue con el foco. No hace falta forzar
 * `pickerMenuOpen` en cada búsqueda — solo donde el foco se pierde: el
 * click del botón de origen (ver `forceOpen` en runRubricaSearch).
 */

/**
 * Ejecuta la búsqueda de rúbrica. Con texto vacío devuelve el listado por
 * defecto (preferidos primero, hasta `limit`) — paridad legacy (sin `keyI`,
 * rubrica.php hace `LIMIT 0,50` ordenado por preferito) — para que el
 * autocomplete muestre opciones al abrirlo, sin escribir.
 */
async function runRubricaSearch(
  text: string,
  forceOpen = false,
): Promise<void> {
  if (
    lastQuery?.google === false &&
    lastQuery.text === text &&
    pickerItems.value.length > 0
  ) {
    startSearch();
    pickerLoading.value = false;
    if (forceOpen) pickerMenuOpen.value = true;
    return;
  }
  const isLatest = startSearch();
  pickerLoading.value = true;
  pickerError.value = false;
  try {
    const rows = await rubricaService.search({
      text,
      limit: text ? 12 : 50,
      // Paridad legacy: la rúbrica es la del CLIENTE de la expedición
      // (rubrica.php?idcli=<id_cliente>), no la del operador de sesión.
      id_cliente: Number(cargo.value?.id_cliente) || undefined,
    });
    if (!isLatest()) return;
    lastQuery = { google: false, text };
    pickerItems.value = rows;
    if (forceOpen && rows.length > 0) pickerMenuOpen.value = true;
  } catch {
    if (!isLatest()) return;
    lastQuery = null;
    pickerItems.value = [];
    pickerError.value = true;
  } finally {
    if (isLatest()) pickerLoading.value = false;
  }
}

/** Autocompletado de Google — paridad SearchPlaceComponent (findair), sin el mínimo de 5 caracteres: aquí el texto corto solo da pocos/ningún resultado, no dispara una llamada de pago extra. */
async function runPlaceSearch(
  text: string,
  forceOpen = false,
): Promise<void> {
  if (!text) {
    startSearch();
    pickerLoading.value = false;
    pickerError.value = false;
    pickerItems.value = [];
    return;
  }
  if (
    lastQuery?.google === true &&
    lastQuery.text === text &&
    pickerItems.value.length > 0
  ) {
    startSearch();
    pickerLoading.value = false;
    return;
  }
  const isLatest = startSearch();
  pickerLoading.value = true;
  pickerError.value = false;
  try {
    const suggestions = await placesService.autocomplete(text);
    if (!isLatest()) return;
    lastQuery = { google: true, text };
    pickerItems.value = suggestions.map(toPlaceRow);
    if (forceOpen && suggestions.length > 0) pickerMenuOpen.value = true;
  } catch {
    if (!isLatest()) return;
    lastQuery = null;
    pickerItems.value = [];
    pickerError.value = true;
  } finally {
    if (isLatest()) pickerLoading.value = false;
  }
}

function onPickerSearch(q: string): void {
  if (pickerTimer) clearTimeout(pickerTimer);
  const trimmed = (q ?? "").trim();
  pickerText.value = trimmed;
  pickerTimer = setTimeout(
    () =>
      void (searchFromPlace.value
        ? runPlaceSearch(trimmed)
        : runRubricaSearch(trimmed)),
    250,
  );
}

/** Precarga el listado por defecto al abrir el menú (solo rúbrica: Google no tiene "listado sin texto"). */
function onPickerFocus(): void {
  if (searchFromPlace.value) return;
  if (pickerItems.value.length === 0 && !pickerLoading.value) {
    void runRubricaSearch("");
  }
  // Si ya hay items, Vuetify reabre el menú solo al recibir el foco
  // (hide-no-data + su propio onMousedownControl) — no hace falta tocarlo.
}

function toggleSource(): void {
  searchFromPlace.value = !searchFromPlace.value;
  pickerItems.value = [];
  pickerSel.value = null;
  pickerMenuOpen.value = false;
  lastQuery = null;
  pickerError.value = false;
  if (pickerTimer) clearTimeout(pickerTimer);
  // Repite lo escrito en el nuevo origen.
  void (searchFromPlace.value
    ? runPlaceSearch(pickerText.value, true)
    : runRubricaSearch(pickerText.value, true));
}

/**
 * RubricaRow viene con nombres "modernos" (city/country/contact_name); las
 * direcciones de cargo usan directamente los nombres de columna legacy
 * (citta/id_paese_iso/attenzione), de ahí el mapeo explícito.
 */
function applyRubricaRow(row: RubricaRow): void {
  local.value = pickedAddress(local.value, {
    nome: row.name ?? "",
    adress: toOneLine(row.adress ?? row.address),
    cap: row.cap ?? "",
    citta: row.city ?? "",
    prov: row.prov ?? "",
    id_paese_iso: row.country ?? "",
    attenzione: row.contact_name ?? "",
    tel: row.tel ?? "",
  });
}

/**
 * La sugerencia de Google solo trae nombre/dirección resumida: hay que pedir
 * el detalle (place_id) para resolver país/ciudad/provincia/CAP, igual que
 * `request_place_details` en el AddressPlaceMapComponent de findair. Google no
 * da contacto, así que queda vacío. Sin detalle no se toca nada.
 */
function applyPlaceDetail(detail: PlaceDetail, name: string): void {
  local.value = pickedAddress(local.value, {
    nome: name,
    adress: detail.address ?? "",
    cap: detail.cap ?? "",
    citta: (detail.city && "long_name" in detail.city
      ? detail.city.long_name
      : "") as string,
    prov: (detail.prov && "short_name" in detail.prov
      ? detail.prov.short_name
      : "") as string,
    id_paese_iso: (detail.country && "short_name" in detail.country
      ? detail.country.short_name
      : "") as string,
  });
}

async function applyPlaceRow(row: PlacePickerRow): Promise<boolean> {
  pickerLoading.value = true;
  pickerError.value = false;
  try {
    const detail = await placesService.detail(row.place_id);
    if (!detail) {
      pickerError.value = true;
      return false;
    }
    applyPlaceDetail(detail, row.name ?? "");
    return true;
  } catch {
    pickerError.value = true;
    return false;
  } finally {
    pickerLoading.value = false;
  }
}

async function onPickerPick(row: PickerRow | null): Promise<void> {
  if (!row) return;
  // Clear the autocomplete value so the same entry can be re-picked later.
  pickerSel.value = null;
  if (isPlaceRow(row)) {
    if (!(await applyPlaceRow(row))) return;
  } else {
    applyRubricaRow(row);
  }
  await afterPick();
}

/**
 * Elegida una dirección (rúbrica, Google o mapa): limpia sugerencias, marca
 * el formulario como modificado y comprueba la zona remota.
 */
async function afterPick(): Promise<void> {
  citySuggestions.value = [];
  markDirty();
  // Zona remota, como al teclear. Sin lookupCap: pisaría la ciudad/provincia elegidas.
  const country = String(local.value.id_paese_iso ?? "").toUpperCase();
  const cap = String(local.value.cap ?? "");
  if (country && cap) {
    await check(
      country,
      cap,
      String(local.value.citta ?? ""),
      props.tipo === "D" ? "x1" : "x2",
    );
  }
}

// ─── Selector en el mapa ─────────────────────────────────────
const mapOpen = ref(false);

/** Dirección resuelta desde el mapa: sustituye la actual, como al elegir de Google. */
async function onMapSelect(detail: PlaceDetail): Promise<void> {
  applyPlaceDetail(detail, "");
  await afterPick();
}
</script>
