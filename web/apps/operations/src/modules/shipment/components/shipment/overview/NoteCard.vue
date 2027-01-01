<template>
  <section class="card-tmwe card-tmwe--alt" data-notes-card>
    <CardHeader
      icon="mdi-note-text-outline"
      :title="t('shipment.cards.note.title')"
    >
      <template #badge>
        <span v-if="filledCount" class="note-badge">{{ filledCount }}</span>
      </template>
      <template #actions>
        <v-btn
          icon="mdi-arrow-expand"
          variant="text"
          size="x-small"
          density="comfortable"
          :title="t('shipment.cards.note.open_full')"
          @click="ui.openModal('note')"
        />
      </template>
    </CardHeader>

    <FichaNotesRows :notes="noteFields" :readonly="isReadonly" />
  </section>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { storeToRefs } from "pinia";
import { useShipmentStore } from "@shipment/stores/shipment.store";
import { useShipmentState } from "@shipment/composables/useShipmentState";
import { useUiStore } from "@shipment/stores/ui.store";
import { useFieldBinding } from "@shipment/composables/useFieldBinding";
import CardHeader from "@shipment/components/shell/CardHeader.vue";
import FichaNotesRows from "@shared/detail/FichaNotesRows.vue";

const { t } = useI18n();
const store = useShipmentStore();
const { shipment } = storeToRefs(store);
const { readonly } = useShipmentState(shipment);
const ui = useUiStore();

// Same one-field→commit-on-blur bindings the notes modal uses, so editing here
// persists (and fires the legacy side-effects) exactly like the modal does.
const note = useFieldBinding("note", "");
const noteOperative = useFieldBinding("note_operative", "");
const noteXdestin = useFieldBinding("note_x_destin", "");

// La columna `note` es la nota para el CORRIER (Express_Booking_Service la
// guarda ahí; no es interna), y `note_operative` es la nota interna de
// staff, no visible al cliente (Shipment_Management_Service::
// append_internal_note). Las etiquetas estaban cruzadas: "note" se
// mostraba como "Nota interna" y "note_operative" como "Nota operativa",
// así que la nota que el cliente escribe para el transportista aparecía
// bajo el título "Nota interna" (colaudo 16/11, punto 2).
const noteFields = computed(() => [
  { key: "note", label: t("shipment.modals.note.courier"), binding: note },
  {
    key: "note_operative",
    label: t("shipment.modals.note.internal"),
    binding: noteOperative,
  },
  {
    key: "note_x_destin",
    label: t("shipment.modals.note.destination"),
    binding: noteXdestin,
  },
]);

const isReadonly = computed<boolean>(() => readonly("note"));

const filledCount = computed(
  () => noteFields.value.filter((n) => !!n.binding.local).length,
);
</script>

<style scoped>
.note-badge {
  font-size: 11px;
  font-weight: 700;
  min-width: 16px;
  height: 16px;
  padding: 0 5px;
  border-radius: 8px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: rgb(var(--v-theme-primary));
  color: rgb(var(--v-theme-on-primary));
}
</style>
