<template>
  <div class="data-view">
    <div class="data-view__bar">
      <v-text-field
        v-model="filter"
        :placeholder="t('copilot.view.filter')"
        :aria-label="t('copilot.view.filter')"
        prepend-inner-icon="mdi-magnify"
        density="compact"
        variant="outlined"
        hide-details
      />
      <v-btn
        icon="mdi-download"
        size="small"
        variant="text"
        :aria-label="t('copilot.view.export')"
        :title="t('copilot.view.export')"
        @click="exportCsv"
      />
    </div>
    <div class="data-view__scroll">
      <table>
        <thead>
          <tr>
            <th v-for="column in view.columns" :key="column" :aria-sort="ariaSort(column)">
              <button type="button" @click="toggleSort(column)">
                {{ label(column) }}
                <v-icon
                  v-if="sort?.column === column"
                  :icon="sort.dir === 1 ? 'mdi-arrow-up' : 'mdi-arrow-down'"
                  size="12"
                />
              </button>
            </th>
            <th />
          </tr>
        </thead>
        <tbody>
          <tr v-for="(row, i) in pageRows" :key="i">
            <!-- Siempre texto: los datos pueden traer cualquier cosa. -->
            <td v-for="column in view.columns" :key="column">{{ row[column] ?? "" }}</td>
            <td>
              <v-btn
                v-if="rowTarget(row)"
                icon="mdi-open-in-new"
                size="x-small"
                variant="text"
                :aria-label="t('copilot.view.open')"
                @click="open(row)"
              />
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <div class="data-view__foot">
      <span>{{ t("copilot.view.count", { shown: rows.length, total: view.total }) }}</span>
      <span v-if="view.truncated">· {{ t("copilot.view.truncated") }}</span>
      <v-spacer />
      <template v-if="pages > 1">
        <v-btn icon="mdi-chevron-left" size="x-small" variant="text" :disabled="page === 0" :aria-label="t('copilot.view.previous')" @click="page--" />
        <span>{{ page + 1 }}/{{ pages }}</span>
        <v-btn icon="mdi-chevron-right" size="x-small" variant="text" :disabled="page >= pages - 1" :aria-label="t('copilot.view.next')" @click="page++" />
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";
import { rowTarget, toCsv, visibleRows, type Row } from "../services/views";
import type { CopilotTableView } from "../types";

const PAGE_SIZE = 25;

const props = defineProps<{ view: CopilotTableView }>();
const { t, te } = useI18n();
const router = useRouter();

const filter = ref("");
const sort = ref<{ column: string; dir: 1 | -1 } | null>(null);
const page = ref(0);

const rows = computed(() => visibleRows(props.view, filter.value, sort.value));
const pages = computed(() => Math.max(1, Math.ceil(rows.value.length / PAGE_SIZE)));
const pageRows = computed(() =>
  rows.value.slice(page.value * PAGE_SIZE, (page.value + 1) * PAGE_SIZE),
);
watch([filter, sort], () => (page.value = 0));

function label(column: string): string {
  const key = `copilot.view.col.${column}`;
  return te(key) ? t(key) : column.replace(/_/g, " ");
}
function toggleSort(column: string): void {
  sort.value =
    sort.value?.column === column
      ? { column, dir: sort.value.dir === 1 ? -1 : 1 }
      : { column, dir: 1 };
}
function ariaSort(column: string): "ascending" | "descending" | "none" {
  if (sort.value?.column !== column) return "none";
  return sort.value.dir === 1 ? "ascending" : "descending";
}
function open(row: Row): void {
  const target = rowTarget(row);
  if (target) void router.push(target);
}
function exportCsv(): void {
  // BOM: Excel lee así los acentos.
  const blob = new Blob(["\ufeff" + toCsv(props.view.columns, rows.value)], {
    type: "text/csv;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${props.view.source}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
</script>

<style scoped>
.data-view {
  margin-top: 8px;
  min-width: 0;
}
.data-view__bar,
.data-view__foot {
  display: flex;
  align-items: center;
  gap: 6px;
}
.data-view__foot {
  font-size: 12px;
  opacity: 0.75;
}
.data-view__scroll {
  overflow: auto;
  max-height: 340px;
  margin: 6px 0 2px;
}
table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
}
th,
td {
  padding: 4px 8px;
  text-align: left;
  white-space: nowrap;
  border-bottom: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
}
th {
  position: sticky;
  top: 0;
  background: rgb(var(--v-theme-surface));
  text-transform: capitalize;
}
th button {
  font: inherit;
  font-weight: 600;
}
</style>
