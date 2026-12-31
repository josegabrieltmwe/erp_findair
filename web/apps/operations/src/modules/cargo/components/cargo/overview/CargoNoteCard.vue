<template>
  <section class="card-tmwe card-tmwe--alt" data-notes-card>
    <CardHeader icon="mdi-note-text-outline" :title="t('platform.ops.notes')">
      <template #badge>
        <span v-if="filledCount" class="note-badge">{{ filledCount }}</span>
      </template>
    </CardHeader>

    <!-- Una pestaña por nota. La que tiene contenido se tiñe y lleva un punto, así no pasa desapercibida. -->
    <div class="ntabs" role="tablist" :aria-label="t('platform.ops.notes')">
      <button
        v-for="(n, i) in noteFields"
        :key="n.key"
        type="button"
        role="tab"
        class="ntab"
        :class="[
          `ntab--k${i + 2}`,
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
import { useCargoStore } from "@cargo/stores/cargo.store";
import { useCargoState } from "@cargo/composables/useCargoState";
import { useFieldBinding } from "@cargo/composables/useFieldBinding";
import CardHeader from "@cargo/components/shell/CardHeader.vue";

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
const active = ref<string>("note_operative");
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
.ntab--has {
  color: rgb(var(--v-theme-on-surface));
  font-weight: 600;
}
.ntab--has.ntab--k2 .ntab-dot {
  background: rgb(var(--v-theme-primary));
}
.ntab--has.ntab--k3 .ntab-dot {
  background: rgb(var(--v-theme-success));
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
