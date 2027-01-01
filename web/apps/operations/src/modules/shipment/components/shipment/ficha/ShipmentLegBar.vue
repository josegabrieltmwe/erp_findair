<template>
  <!--
    Barra de contexto y acciones de una expedición: courier, estado, dueño, vínculos y notas a la izquierda; siguiente
    paso, comunicación, documentos y tracking a la derecha. La usa la cabecera de la ficha de courier y la del cargo
    cuando hay un tramo abierto (así el tramo no lleva una segunda cabecera).
  -->
  <div class="slb">
    <div class="fh-ctx">
      <button
        v-if="withDate"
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
      <!-- Documentos y tracking juntos: un solo botón. -->
      <v-menu location="bottom end" offset="4">
        <template #activator="{ props: menuProps }">
          <button
            v-bind="menuProps"
            type="button"
            class="fh-icon"
            :title="t('shipment.layout.documents')"
            :aria-label="t('shipment.layout.documents')"
            data-testid="ficha-docs-menu"
          >
            <v-icon icon="mdi-file-document-multiple-outline" size="18" />
          </button>
        </template>
        <v-list density="compact">
          <v-list-item
            prepend-icon="mdi-file-document-multiple-outline"
            :title="t('shipment.layout.documents')"
            @click="ui.openDoc()"
          />
          <v-list-item
            prepend-icon="mdi-truck-fast"
            :title="t('shipment.layout.tracking_events')"
            @click="ui.openTracking()"
          />
        </v-list>
      </v-menu>
      <!-- Última posición fija de la barra: «⋯ Más operaciones». -->
      <ShipmentOperationsMenu v-if="withOps" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { storeToRefs } from "pinia";
import { useI18n } from "vue-i18n";
import type { ContactRecipient } from "@shared/detail/ContactMenu.vue";
import { useShipmentStore } from "@shipment/stores/shipment.store";
import { useUiStore } from "@shipment/stores/ui.store";
import MiniStatusBar from "@shipment/components/shell/MiniStatusBar.vue";
import ShipmentNextStep from "@shipment/components/shell/ShipmentNextStep.vue";
import ShipmentCommunicationMenu from "./ShipmentCommunicationMenu.vue";
import ShipmentOperationsMenu from "./ShipmentOperationsMenu.vue";
import ShipmentOwnerChip from "@shipment/components/shipment/owner/ShipmentOwnerChip.vue";
import ConsolidataProjectChip from "@/modules/consolidata/components/ConsolidataProjectChip.vue";
import CargoParentChip from "@shipment/components/shipment/relations/CargoParentChip.vue";

const props = defineProps<{
  viewId?: number | null;
  /** Muestra también la fecha de envío (editable): la cabecera del courier ya la lleva en su fila 1. */
  withDate?: boolean;
  /** Añade al final de las acciones el menú «⋯ Más operaciones» (todas las acciones en una sola zona). */
  withOps?: boolean;
}>();

const { t } = useI18n();
const ui = useUiStore();
const store = useShipmentStore();
const { shipment, pickup, destination } = storeToRefs(store);

/** El store aún puede tener el registro anterior mientras carga el pedido: no se pintan sus chips. */
const sameRecord = computed<boolean>(
  () => props.viewId == null || Number(shipment.value?.id) === props.viewId,
);

/** Courier asignado (si lo hay). */
const courier = computed<string>(() => {
  const s = shipment.value as Record<string, unknown> | null;
  return String(
    s?.fornitore_descr ?? s?.id_fornitore_nome ?? s?.id_fornitore_label ?? "",
  );
});
/** Notas con contenido (courier, interna, destino): se avisa para que no pasen desapercibidas. */
const notesCount = computed<number>(() => {
  const s = shipment.value as Record<string, unknown> | null;
  return ["note", "note_operative", "note_x_destin"].filter(
    (k) => String(s?.[k] ?? "").trim() !== "",
  ).length;
});
function goToNotes(): void {
  // Con el cargo y un tramo en la misma pantalla hay dos tarjetas de notas: la visible es la buena.
  [...document.querySelectorAll<HTMLElement>("[data-notes-card]")]
    .find((el) => el.offsetParent !== null)
    ?.scrollIntoView({ behavior: "smooth", block: "center" });
}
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
</script>

<style scoped>
.slb {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px 10px;
  min-width: 0;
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
</style>
