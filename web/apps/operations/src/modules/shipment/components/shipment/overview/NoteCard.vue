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

    <!-- Una pestaña por nota. La que tiene contenido se tiñe y lleva un punto, así no pasa desapercibida. -->
    <div
      class="ntabs"
      role="tablist"
      :aria-label="t('shipment.cards.note.title')"
    >
      <button
        v-for="(n, i) in noteFields"
        :key="n.key"
        type="button"
        role="tab"
        class="ntab"
        :class="[
          `ntab--k${i + 1}`,
          { 'ntab--has': !!n.binding.local, 'ntab--on': active === n.key },
        ]"
        :aria-selected="active === n.key"
        :data-testid="`note-tab-${n.key}`"
        @click="active = n.key"
      >
        <span class="ntab-dot" />{{ n.label }}
      </button>
    </div>
    <div class="npane" role="tabpanel">
      <v-textarea
        v-for="n in noteFields.filter((f) => f.key === active)"
        :key="n.key"
        v-model="n.binding.local"
        :rows="4"
        auto-grow
        density="compact"
        variant="plain"
        hide-details
        class="note-edit"
        :readonly="isReadonly"
        :placeholder="isReadonly ? '' : t('platform.ops.note_placeholder')"
        :data-testid="`note-edit-${n.key}`"
        @blur="n.binding.commit()"
      />
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import { storeToRefs } from "pinia";
import { useShipmentStore } from "@shipment/stores/shipment.store";
import { useShipmentState } from "@shipment/composables/useShipmentState";
import { useUiStore } from "@shipment/stores/ui.store";
import { useFieldBinding } from "@shipment/composables/useFieldBinding";
import CardHeader from "@shipment/components/shell/CardHeader.vue";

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

const active = ref<string>("note");
</script>

<style scoped>
.ntabs {
  display: flex;
  gap: 4px;
  border-bottom: 1px solid rgba(var(--v-border-color), 0.12);
}
.ntab {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 10px;
  border: 0;
  border-bottom: 2px solid transparent;
  background: none;
  font: inherit;
  font-size: 12.5px;
  color: rgba(var(--v-theme-on-surface), 0.6);
  cursor: pointer;
  min-width: 0;
}
.ntab:hover {
  color: rgb(var(--v-theme-on-surface));
}
.ntab--on {
  color: rgb(var(--v-theme-on-surface));
  border-bottom-color: rgba(var(--v-theme-on-surface), 0.4);
}
.ntab-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: rgba(var(--v-theme-on-surface), 0.2);
}
/* Con contenido: cada nota con su color. */
.ntab--has {
  color: rgb(var(--v-theme-on-surface));
  font-weight: 600;
}
.ntab--has.ntab--k1 .ntab-dot {
  background: rgb(var(--v-theme-warning));
}
.ntab--has.ntab--k2 .ntab-dot {
  background: rgb(var(--v-theme-primary));
}
.ntab--has.ntab--k3 .ntab-dot {
  background: rgb(var(--v-theme-success));
}
.ntab--has.ntab--k1 {
  background: rgba(var(--v-theme-warning), 0.14);
}
.ntab--has.ntab--k2 {
  background: rgba(var(--v-theme-primary), 0.12);
}
.ntab--has.ntab--k3 {
  background: rgba(var(--v-theme-success), 0.12);
}
.ntab--has.ntab--on {
  border-bottom-color: currentColor;
}
.npane {
  padding-top: 6px;
  min-height: 96px;
}
.note-edit :deep(textarea) {
  font-size: 13px;
  line-height: 1.4;
}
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
