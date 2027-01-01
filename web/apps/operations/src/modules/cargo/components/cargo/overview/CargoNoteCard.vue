<template>
  <section class="card-tmwe card-tmwe--alt" data-notes-card>
    <CardHeader icon="mdi-note-text-outline" :title="t('platform.ops.notes')">
      <template #badge>
        <span v-if="filledCount" class="note-badge">{{ filledCount }}</span>
      </template>
    </CardHeader>

    <FichaNotesRows :notes="noteFields" :readonly="isReadonly" />
  </section>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { storeToRefs } from "pinia";
import { useCargoStore } from "@cargo/stores/cargo.store";
import { useCargoState } from "@cargo/composables/useCargoState";
import { useFieldBinding } from "@cargo/composables/useFieldBinding";
import CardHeader from "@cargo/components/shell/CardHeader.vue";
import FichaNotesRows from "@shared/detail/FichaNotesRows.vue";

const { t } = useI18n();
const { cargo } = storeToRefs(useCargoStore());
const { readonly } = useCargoState(cargo);

// Mismos enlaces «un campo, se guarda al salir» que el resto de la ficha.
const noteOperative = useFieldBinding("note_operative", "");
const noteXdest = useFieldBinding("note_x_destin", "");

const noteFields = computed(() => [
  {
    key: "note_operative",
    label: t("cargo.verifiche.operational_notes"),
    binding: noteOperative,
  },
  {
    key: "note_x_destin",
    label: t("cargo.verifiche.recipient_notes"),
    binding: noteXdest,
  },
]);
const isReadonly = computed<boolean>(() => readonly("note_operative"));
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
