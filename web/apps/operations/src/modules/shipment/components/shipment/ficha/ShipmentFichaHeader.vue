<template>
  <div
    class="fh"
    :class="{ 'fh--panel': mode === 'panel' }"
    data-testid="ficha-header"
  >
    <!-- Línea 1: identidad. Anterior / siguiente (modal) o volver (página), número, cliente, operaciones y cerrar. -->
    <div class="fh-l1">
      <v-btn
        v-if="mode === 'page'"
        size="small"
        variant="text"
        prepend-icon="mdi-chevron-left"
        data-testid="ficha-back"
        @click="$emit('back')"
      >
        {{ t("platform.records.back_to_list") }}
      </v-btn>
      <div v-if="mode !== 'panel' && navigator" class="fh-nav">
        <v-btn
          icon="mdi-chevron-left"
          size="small"
          variant="text"
          :disabled="!navigator.hasPrev.value"
          :title="t('shipment.overlay.prev')"
          @click="navigator.goPrev()"
        />
        <span class="fh-pos">
          <template v-if="navigator.index.value >= 0">
            {{ navigator.index.value + 1 }} /
            {{ navigator.total.value || navigator.cached.value }}
          </template>
        </span>
        <v-btn
          icon="mdi-chevron-right"
          size="small"
          variant="text"
          :disabled="!navigator.hasNext.value"
          :title="t('shipment.overlay.next')"
          @click="navigator.goNext()"
        />
      </div>

      <div class="fh-num">#{{ shipment?.id ?? viewId ?? "—" }}</div>
      <button class="fh-client" type="button" @click="ui.openModal('cliente')">
        <SelfRegisteredBadge :mark="shipment?.self_registration" />
        <span class="fh-client-name" :title="clientName">{{ clientName }}</span>
        <span class="fh-client-sub">{{ clientSubtitle }}</span>
        <v-icon icon="mdi-pencil-outline" size="14" class="fh-client-edit" />
      </button>

      <FichaRouteStrip
        :from="routeFrom"
        :to="routeTo"
        :progress="routeProgress"
      />

      <button
        type="button"
        class="fh-sub"
        :title="
          subtitle
            ? t('shipment.header.edit_dates')
            : t('shipment.header.set_dates_title')
        "
        @click="ui.openModal('dates')"
      >
        {{ subtitle || t("shipment.header.set_dates") }}
      </button>

      <v-spacer />
      <div class="fh-end">
        <img
          v-if="shipment?.partner_mark?.logo"
          class="fh-logo"
          :src="shipment.partner_mark.logo"
          :alt="shipment.partner_mark.name"
          :title="shipment.partner_mark.name"
          data-testid="ficha-partner-logo"
        />
        <span
          v-else-if="shipment?.partner_mark?.name"
          class="fh-chip"
          data-testid="ficha-partner-name"
          >{{ shipment.partner_mark.name }}</span
        >

        <ShipmentOperationsMenu />
        <template v-if="mode !== 'page'">
          <v-btn
            :href="fullPageHref"
            target="_blank"
            rel="noopener"
            variant="text"
            size="small"
            icon="mdi-open-in-new"
            :title="t('shipment.overlay.open_full_page')"
            data-testid="ficha-open-page"
          />
          <v-btn
            variant="text"
            size="small"
            icon="mdi-close"
            :title="t('shipment.overlay.close')"
            data-testid="ficha-close"
            @click="$emit('close')"
          />
        </template>
      </div>
    </div>

    <!-- Línea 2: contexto a la izquierda; siguiente paso y comunicación a la derecha. -->
    <div class="fh-l2">
      <div class="fh-ctx">
        <span v-if="courier" class="fh-chip" data-testid="ficha-courier">{{
          courier
        }}</span>
        <MiniStatusBar @click="ui.openModal('stato')" />
        <ShipmentOwnerChip v-if="sameRecord" />
        <ConsolidataProjectChip v-if="sameRecord" :shipment-id="store.id" />
        <CargoParentChip v-if="sameRecord" placement="header" />
        <button
          v-if="notesCount > 0"
          type="button"
          class="fh-chip fh-chip--note"
          data-testid="ficha-notes-chip"
          :title="t('shipment.cards.note.title')"
          @click="goToNotes"
        >
          <v-icon icon="mdi-note-text-outline" size="13" />{{
            t("platform.ops.notes_chip", { n: notesCount })
          }}
        </button>
      </div>
      <div class="fh-actions">
        <ShipmentNextStep />
        <ShipmentCommunicationMenu :recipients="contactRecipients" />
        <button
          type="button"
          class="fh-icon"
          :title="t('shipment.layout.documents')"
          @click="ui.openDoc()"
        >
          <v-icon icon="mdi-file-document-multiple-outline" size="18" />
        </button>
        <button
          type="button"
          class="fh-icon"
          :title="t('shipment.layout.tracking_events')"
          @click="ui.openTracking()"
        >
          <v-icon icon="mdi-truck-fast" size="18" />
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { storeToRefs } from "pinia";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";
import SelfRegisteredBadge from "@shared/listing/SelfRegisteredBadge.vue";
import FichaRouteStrip from "@shared/detail/FichaRouteStrip.vue";
import { countryFlagEmoji } from "@shipment/utils/country";
import { useShipmentLifecycle } from "@shipment/composables/useShipmentLifecycle";
import type { ContactRecipient } from "@shared/detail/ContactMenu.vue";
import { useShipmentStore } from "@shipment/stores/shipment.store";
import { useUiStore } from "@shipment/stores/ui.store";
import type { useRecordNavigator } from "@shipment/composables/useRecordNavigator";
import MiniStatusBar from "@shipment/components/shell/MiniStatusBar.vue";
import ShipmentNextStep from "@shipment/components/shell/ShipmentNextStep.vue";
import ShipmentCommunicationMenu from "./ShipmentCommunicationMenu.vue";
import ShipmentOperationsMenu from "./ShipmentOperationsMenu.vue";
import ShipmentOwnerChip from "@shipment/components/shipment/owner/ShipmentOwnerChip.vue";
import ConsolidataProjectChip from "@/modules/consolidata/components/ConsolidataProjectChip.vue";
import CargoParentChip from "@shipment/components/shipment/relations/CargoParentChip.vue";

const props = defineProps<{
  mode: "modal" | "page" | "panel";
  /** Solo en el modal: la cohorte del listado para anterior / siguiente. */
  navigator?: ReturnType<typeof useRecordNavigator>;
  viewId?: number | null;
}>();
defineEmits<{ (e: "close"): void; (e: "back"): void }>();

const { t } = useI18n();
const router = useRouter();
const route = useRoute();
const ui = useUiStore();
const store = useShipmentStore();
const { shipment, pickup, destination } = storeToRefs(store);

/** El store aún puede tener el registro anterior mientras carga el pedido: no se pintan sus chips. */
const sameRecord = computed<boolean>(
  () => props.viewId == null || Number(shipment.value?.id) === props.viewId,
);

/** Ruta resumida «Roma → Madrid», con lo que traen las direcciones de la ficha. */
/** «🇮🇹 Roma»: ciudad y bandera de la dirección; si el envío no trae `origin_address`/`destination_address`, de los campos planos. */
function routeEnd(
  a: Record<string, unknown> | null,
  city: unknown,
  iso: unknown,
): string {
  const name = String(a?.city ?? city ?? "").trim();
  if (!name) return "";
  const flag = countryFlagEmoji(
    String(a?.id_paese_iso ?? a?.country ?? iso ?? ""),
  );
  return flag ? `${flag} ${name}` : name;
}
const routeFrom = computed<string>(() => {
  const s = shipment.value as Record<string, unknown> | null;
  return routeEnd(
    pickup.value as Record<string, unknown> | null,
    s?.part_citta,
    s?.part_id_paese_iso,
  );
});
const routeTo = computed<string>(() => {
  const s = shipment.value as Record<string, unknown> | null;
  return routeEnd(
    destination.value as Record<string, unknown> | null,
    s?.dest_citta,
    s?.dest_id_paese_iso,
  );
});
/** Avance del ciclo de vida: pasos hechos sobre los que hay. */
const { segments } = useShipmentLifecycle();
const routeProgress = computed<number>(() => {
  const n = segments.value.length;
  if (n < 2) return 0;
  return segments.value.filter((x) => x === "done").length / (n - 1);
});
/** Courier asignado (si lo hay). */
const courier = computed<string>(() => {
  const s = shipment.value as Record<string, unknown> | null;
  return String(
    s?.fornitore_descr ?? s?.id_fornitore_nome ?? s?.id_fornitore_label ?? "",
  );
});
/** Notas con contenido (courier, interna, destino): se avisa en la cabecera para que no pasen desapercibidas. */
const notesCount = computed<number>(() => {
  const s = shipment.value as Record<string, unknown> | null;
  return ["note", "note_operative", "note_x_destin"].filter(
    (k) => String(s?.[k] ?? "").trim() !== "",
  ).length;
});
function goToNotes(): void {
  document
    .querySelector("[data-notes-card]")
    ?.scrollIntoView({ behavior: "smooth", block: "center" });
}

const clientName = computed<string>(
  () =>
    (shipment.value?.cliente as string | undefined) ||
    `${t("shipment.client_header.client")} —`,
);
const clientSubtitle = computed<string>(() => {
  const s = shipment.value as {
    cod_cliente?: string;
    city_cliente?: string;
  } | null;
  const parts: string[] = [];
  if (s?.cod_cliente) parts.push(`cod. ${s.cod_cliente}`);
  if (s?.city_cliente) parts.push(s.city_cliente);
  const label = t("shipment.client_header.client");
  return parts.length ? `${label} · ${parts.join(" ")}` : label;
});
const subtitle = computed<string>(() => {
  const s = shipment.value as {
    data_sped0?: string;
    data_sped1?: string;
  } | null;
  const m = (s?.data_sped0 || s?.data_sped1 || "").match(
    /^(\d{4})-(\d{2})-(\d{2})/,
  );
  return m
    ? t("shipment.header.shipped_on", { date: `${m[3]}/${m[2]}/${m[1]}` })
    : "";
});

/** Destinatario y remitente, con el teléfono y el e-mail de su dirección. */
function recipientOf(
  key: string,
  label: string,
  a: Record<string, unknown> | null | undefined,
): ContactRecipient {
  return {
    key,
    label,
    subtitle: String(a?.name ?? a?.nome ?? ""),
    phone: String(a?.tel || a?.cell || ""),
    email: String(a?.email ?? a?.mail ?? ""),
  };
}
const contactRecipients = computed<ContactRecipient[]>(() => [
  recipientOf(
    "dest",
    t("platform.contact.recipient"),
    destination.value as Record<string, unknown> | null,
  ),
  recipientOf(
    "pick",
    t("platform.contact.sender"),
    pickup.value as Record<string, unknown> | null,
  ),
]);

/** Ficha en página en blanco, sin el `view` que mantiene abierto el modal. */
const fullPageHref = computed(() => {
  const id = props.viewId ?? shipment.value?.id;
  if (!id) return undefined;
  const q = { ...route.query };
  delete q.view;
  return router.resolve({
    name: "shipment-detail",
    params: { id: String(id) },
    query: q,
  }).href;
});
</script>

<style scoped>
.fh {
  background: rgb(var(--v-theme-surface));
  border-bottom: 1px solid rgba(var(--v-border-color), 0.12);
}
.fh-l1,
.fh-l2 {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px 10px;
  padding: 8px 14px;
}
.fh-ctx {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px 10px;
  flex: 1 1 320px;
  min-width: 0;
}
/* Las acciones viajan juntas: si no caben, pasan a la línea siguiente enteras, nunca partidas. */
.fh-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 0 0 auto;
  margin-left: auto;
}
.fh-l2 {
  padding-top: 0;
  padding-bottom: 8px;
}
/* Fila 1 nunca se parte: a la derecha el grupo logo + menús; el cliente cede y se corta con «…». */
.fh-l1 {
  flex-wrap: nowrap;
  padding-bottom: 2px;
}
.fh-end {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: 0 0 auto;
}
.fh-nav {
  display: flex;
  align-items: center;
  gap: 2px;
}
.fh-pos {
  min-width: 56px;
  text-align: center;
  font-size: 12px;
  font-feature-settings: "tnum";
  color: rgb(var(--v-theme-on-surface-variant));
}
.fh-num {
  font-size: 19px;
  font-weight: 600;
  font-feature-settings: "tnum";
}
.fh-client {
  min-width: 0;
  flex: 0 1 auto;
  display: inline-flex;
  align-items: baseline;
  gap: 8px;
  max-width: 560px;
  padding: 2px 8px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.fh-client:hover {
  background: rgba(var(--v-theme-primary), 0.08);
}
.fh-client-name {
  font-size: 17px;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.fh-client-sub {
  font-size: 12px;
  color: rgb(var(--v-theme-on-surface-variant));
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.fh-client-edit {
  opacity: 0;
  align-self: center;
}
.fh-client:hover .fh-client-edit {
  opacity: 0.7;
}
.fh-sub {
  flex: 0 0 auto;
  white-space: nowrap;
  appearance: none;
  border: 0;
  background: transparent;
  padding: 0;
  font: inherit;
  font-size: 12.5px;
  color: rgb(var(--v-theme-on-surface-variant));
  cursor: pointer;
}
.fh-sub:hover {
  color: rgb(var(--v-theme-primary));
}
.fh-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 1px 10px;
  border: 1px solid rgba(var(--v-border-color), 0.16);
  border-radius: 999px;
  background: transparent;
  font: inherit;
  font-size: 12px;
}
.fh-chip--note {
  background: rgba(var(--v-theme-warning), 0.16);
  border-color: transparent;
  color: rgb(var(--v-theme-on-surface));
  cursor: pointer;
}
.fh-icon {
  width: 34px;
  height: 34px;
  display: grid;
  place-items: center;
  border: 1px solid rgba(var(--v-border-color), 0.16);
  border-radius: 8px;
  background: transparent;
  color: rgb(var(--v-theme-on-surface-variant));
  cursor: pointer;
}
.fh-icon:hover {
  color: rgb(var(--v-theme-primary));
}
/* Panel lateral (~480 px): las dos líneas se parten en filas en vez de desbordar. */
.fh--panel .fh-l1 {
  flex-wrap: wrap;
}
.fh--panel .fh-l2,
.fh--panel .fh-ctx,
.fh--panel .fh-actions {
  flex-wrap: wrap;
}
.fh--panel .fh-client {
  flex: 1 1 140px;
  min-width: 0;
}
.fh-logo {
  height: 22px;
  max-width: 96px;
  object-fit: contain;
}
</style>
