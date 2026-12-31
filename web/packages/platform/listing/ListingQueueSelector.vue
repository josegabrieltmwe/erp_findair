<template>
  <v-menu v-model="open" location="bottom start" :close-on-content-click="true">
    <template #activator="{ props: menuProps }">
      <button
        v-bind="menuProps"
        type="button"
        class="lqs"
        :class="{ 'lqs--open': open }"
        :title="t('listing.queue.change')"
        data-testid="queue-selector"
      >
        <span class="lqs__name">{{ currentLabel }}</span>
        <span
          v-if="currentCount != null"
          class="lqs__count"
          data-testid="queue-selector-count"
        >
          {{ formatCount(currentCount) }}
        </span>
        <v-icon icon="mdi-menu-down" size="20" class="lqs__caret" />
      </button>
    </template>

    <div class="lqs__panel" role="menu">
      <div class="lqs__cols">
        <div v-for="g in groups" :key="g.section" class="lqs__group">
          <div class="lqs__group-title">{{ groupLabel(g.section) }}</div>
          <button
            v-for="q in g.items"
            :key="q.key"
            type="button"
            role="menuitem"
            class="lqs__item"
            :class="{ 'lqs__item--on': modelValue === q.key }"
            :title="queueTitle(q)"
            :data-testid="`queue-${q.key}`"
            @click="emit('select', q.key)"
          >
            <v-icon :icon="q.icon" size="16" class="lqs__item-icon" />
            <span class="lqs__item-name">{{ queueLabel(q.key, q.label) }}</span>
            <span v-if="countOf(q) != null" class="lqs__item-count">
              {{ formatCount(countOf(q) as number) }}
            </span>
          </button>
        </div>
        <div class="lqs__group">
          <div class="lqs__group-title">{{ t("listing.queue.group_all") }}</div>
          <button
            type="button"
            role="menuitem"
            class="lqs__item"
            :class="{ 'lqs__item--on': isAll }"
            data-testid="queue-all"
            @click="emit('select', allKey)"
          >
            <v-icon icon="mdi-format-list-bulleted" size="16" class="lqs__item-icon" />
            <span class="lqs__item-name">{{ allLabel }}</span>
          </button>
        </div>
      </div>
    </div>
  </v-menu>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import type { QueueGroup, QueueItem } from "./queueCatalog";

const props = defineProps<{
  groups: readonly QueueGroup[];
  /** `type` activo del listado. */
  modelValue: string;
  /** Valor que significa «sin cola» (todas). */
  allKey: string;
  allLabel: string;
  /** Prefijo de claves i18n del nombre de cada cola: `${prefix}.${key}.label`. */
  labelKeyPrefix: string;
  /** Prefijo de claves i18n de la explicación de cada cola (tooltip): `${prefix}.${key}`. */
  descKeyPrefix?: string;
  /** Filas de cada cola, por `countKey`. Sin dato, la cola no muestra cifra. */
  counts?: Readonly<Record<string, number>>;
  /** Filas de la cola activa (la cifra viva de la lista, más fresca que `counts`). */
  activeCount?: number | null;
}>();

const emit = defineEmits<{ select: [key: string] }>();
const { t, te, locale } = useI18n();
const open = ref(false);

const isAll = computed(() => !props.modelValue || props.modelValue === props.allKey);

function queueLabel(key: string, fallback: string): string {
  const k = `${props.labelKeyPrefix}.${key}.label`;
  return te(k) ? (t(k) as string) : fallback;
}

/** Tooltip: la descripción traducida (`descKeyPrefix.<type>`) si existe; si no, el nombre de la cola. */
function queueTitle(q: QueueItem): string {
  const k = `${props.descKeyPrefix ?? ""}.${q.key}`;
  return props.descKeyPrefix && te(k) ? (t(k) as string) : queueLabel(q.key, q.label);
}

function groupLabel(section: string): string {
  const k = `listing.queue.groups.${section}`;
  return te(k) ? (t(k) as string) : section;
}

function countOf(q: QueueItem): number | null {
  if (props.modelValue === q.key && props.activeCount != null) return props.activeCount;
  const n = props.counts?.[q.countKey];
  return typeof n === "number" ? n : null;
}

const currentItem = computed<QueueItem | null>(() => {
  for (const g of props.groups) {
    const q = g.items.find((i) => i.key === props.modelValue);
    if (q) return q;
  }
  return null;
});

const currentLabel = computed(() => {
  if (currentItem.value) return queueLabel(currentItem.value.key, currentItem.value.label);
  // Un tipo que no es una cola (p. ej. «en tránsito»): no se hace pasar por «todas».
  return isAll.value ? props.allLabel : (t("listing.queue.label") as string);
});

const currentCount = computed<number | null>(() =>
  currentItem.value ? countOf(currentItem.value) : null,
);

function formatCount(n: number): string {
  return new Intl.NumberFormat(String(locale.value)).format(n);
}
</script>

<style scoped>
.lqs {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  height: 40px;
  padding: 0 10px 0 16px;
  border: 1.5px solid rgb(var(--v-theme-primary));
  border-radius: 10px;
  background: rgb(var(--v-theme-surface));
  color: rgb(var(--v-theme-on-surface));
  font: inherit;
  font-size: 0.9375rem;
  font-weight: 600;
  white-space: nowrap;
  max-width: 360px;
  cursor: pointer;
}
.lqs:hover,
.lqs--open {
  box-shadow: 0 0 0 3px rgba(var(--v-theme-primary), 0.18);
}
.lqs:focus-visible {
  outline: 2px solid rgb(var(--v-theme-primary));
  outline-offset: 2px;
}
.lqs__name {
  overflow: hidden;
  text-overflow: ellipsis;
}
.lqs__count {
  min-width: 26px;
  padding: 1px 9px;
  border-radius: 999px;
  background: rgb(var(--v-theme-primary));
  color: rgb(var(--v-theme-on-primary));
  font-size: 0.75rem;
  font-weight: 600;
  text-align: center;
  font-variant-numeric: tabular-nums;
}
.lqs__panel {
  padding: 14px 16px;
  max-width: min(980px, 94vw);
  max-height: min(72vh, 680px);
  overflow: auto;
  border-radius: 10px;
  background: rgb(var(--v-theme-surface));
  box-shadow: 0 8px 28px rgba(0, 0, 0, 0.22);
}
.lqs__cols {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 6px 18px;
  min-width: min(700px, 88vw);
}
.lqs__group-title {
  margin: 0 0 4px;
  padding: 0 10px;
  font-size: 0.6875rem;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: rgba(var(--v-theme-on-surface), 0.6);
}
.lqs__item {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 7px 10px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: rgb(var(--v-theme-on-surface));
  font: inherit;
  font-size: 0.875rem;
  font-weight: 400;
  text-align: left;
  cursor: pointer;
}
.lqs__item:hover,
.lqs__item:focus-visible {
  background: rgba(var(--v-theme-primary), 0.1);
  outline: none;
}
.lqs__item--on,
.lqs__item--on:hover {
  background: rgb(var(--v-theme-primary));
  color: rgb(var(--v-theme-on-primary));
  font-weight: 600;
}
.lqs__item-icon {
  opacity: 0.7;
}
.lqs__item--on .lqs__item-icon {
  opacity: 1;
}
.lqs__item-name {
  flex: 1;
  min-width: 0;
}
.lqs__item-count {
  min-width: 24px;
  text-align: right;
  font-size: 0.75rem;
  font-weight: 400;
  opacity: 0.65;
  font-variant-numeric: tabular-nums;
}
.lqs__item--on .lqs__item-count {
  font-weight: 600;
  opacity: 1;
}
</style>
