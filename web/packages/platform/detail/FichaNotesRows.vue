<template>
  <!--
    Notas de la ficha como filas: etiqueta, vista previa de dos líneas y un lápiz. Pulsar la fila abre un cuadro para
    editar esa nota y Guardar la almacena. Así todas las notas se leen de un vistazo y el campo de texto no ocupa sitio.
  -->
  <div class="nrows" data-testid="ficha-notes">
    <button
      v-for="(n, i) in notes"
      :key="n.key"
      type="button"
      class="nrow"
      :class="[`nrow--k${(i % 3) + 1}`, { 'nrow--has': !!n.binding.local }]"
      :title="readonly ? n.label : t('platform.ops.note_edit', { n: n.label })"
      :data-testid="`note-row-${n.key}`"
      @click="openEditor(n)"
    >
      <span class="nrow-dot" />
      <span class="nrow-body">
        <span class="nrow-label">{{ n.label }}</span>
        <span v-if="n.binding.local" class="nrow-text">{{
          n.binding.local
        }}</span>
        <span v-else class="nrow-empty">{{
          readonly ? "—" : t("platform.ops.note_add")
        }}</span>
      </span>
      <v-icon
        v-if="!readonly"
        :icon="n.binding.local ? 'mdi-pencil-outline' : 'mdi-plus'"
        size="16"
        class="nrow-icon"
      />
    </button>

    <v-dialog v-model="open" max-width="520" scrollable>
      <v-card v-if="editing" :data-testid="`note-dialog-${editing.key}`">
        <v-card-title class="text-subtitle-1">{{ editing.label }}</v-card-title>
        <v-card-text>
          <v-textarea
            v-model="draft"
            :rows="6"
            auto-grow
            autofocus
            hide-details
            variant="outlined"
            density="compact"
            :readonly="readonly"
            :placeholder="t('platform.ops.note_placeholder')"
            data-testid="note-dialog-text"
          />
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="open = false">{{
            readonly ? t("common.close") : t("common.cancel")
          }}</v-btn>
          <v-btn
            v-if="!readonly"
            color="primary"
            variant="flat"
            :loading="saving"
            data-testid="note-dialog-save"
            @click="save"
            >{{ t("common.save") }}</v-btn
          >
        </v-card-actions>
      </v-card>
    </v-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref } from "vue";
import { useI18n } from "vue-i18n";

export interface FichaNote {
  key: string;
  label: string;
  /** Vinculación «un campo, se guarda al confirmar»: `local` es el texto y `commit` lo persiste. */
  binding: { local: string; commit: () => Promise<void> };
}

defineProps<{ notes: FichaNote[]; readonly?: boolean }>();

const { t } = useI18n();
const open = ref(false);
const editing = ref<FichaNote | null>(null);
const draft = ref("");
const saving = ref(false);

function openEditor(n: FichaNote): void {
  editing.value = n;
  draft.value = n.binding.local ?? "";
  open.value = true;
}

async function save(): Promise<void> {
  const n = editing.value;
  if (!n) return;
  saving.value = true;
  try {
    n.binding.local = draft.value;
    await n.binding.commit();
    open.value = false;
  } finally {
    saving.value = false;
  }
}
</script>

<style scoped>
.nrows {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.nrow {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  width: 100%;
  padding: 6px 8px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.nrow:hover {
  background: rgba(var(--v-theme-on-surface), 0.05);
}
.nrow-dot {
  flex: 0 0 auto;
  width: 8px;
  height: 8px;
  margin-top: 6px;
  border-radius: 50%;
  background: rgba(var(--v-theme-on-surface), 0.2);
}
.nrow--has.nrow--k1 .nrow-dot {
  background: rgb(var(--v-theme-primary));
}
.nrow--has.nrow--k2 .nrow-dot {
  background: rgb(var(--v-theme-success));
}
.nrow--has.nrow--k3 .nrow-dot {
  background: rgb(var(--v-theme-warning));
}
.nrow-body {
  display: flex;
  flex-direction: column;
  min-width: 0;
  flex: 1 1 auto;
}
.nrow-label {
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: rgb(var(--v-theme-on-surface-variant));
}
.nrow-text {
  font-size: 13px;
  line-height: 1.35;
  white-space: pre-line;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.nrow-empty {
  font-size: 13px;
  color: rgba(var(--v-theme-on-surface), 0.45);
}
.nrow-icon {
  flex: 0 0 auto;
  margin-top: 4px;
  opacity: 0.55;
}
.nrow:hover .nrow-icon {
  opacity: 1;
}
</style>
