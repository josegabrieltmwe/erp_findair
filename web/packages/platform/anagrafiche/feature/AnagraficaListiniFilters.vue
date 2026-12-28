<template>
  <div data-testid="listini-filters">
    <!-- Barra principal (grid compartido cm-filters) -->
    <div class="cm-filters">
      <v-text-field
        :model-value="modelValue.search"
        :label="t('common.search')"
        :placeholder="t('anagrafiche.listini.search_hint')"
        :prepend-inner-icon="mdiMagnify"
        density="compact" variant="outlined" hide-details clearable
        class="cm-filter-search"
        data-testid="f-search"
        @update:model-value="(v: string | null) => set('search', v ?? '')"
      />
      <v-select :model-value="modelValue.countries" :items="countryItems" :label="t('anagrafiche.listini.f_paese')"
        multiple density="compact" variant="outlined" hide-details clearable class="cm-filter-narrow"
        @update:model-value="(v: string[] | null) => set('countries', v ?? [])" />
      <v-select :model-value="modelValue.types" :items="typeItems" :label="t('anagrafiche.listini.f_tipo_srv')"
        multiple density="compact" variant="outlined" hide-details clearable class="cm-filter-narrow"
        @update:model-value="(v: string[] | null) => set('types', v ?? [])" />
      <v-select :model-value="modelValue.imp" :items="importItems" :label="t('anagrafiche.listini.f_import')"
        density="compact" variant="outlined" hide-details clearable class="cm-filter-narrow"
        @update:model-value="(v: 'S' | 'N' | null) => set('imp', v ?? null)" />
      <v-select :model-value="modelValue.lp" :items="lpItems" :label="t('anagrafiche.listini.f_lp')"
        density="compact" variant="outlined" hide-details clearable class="cm-filter-narrow"
        @update:model-value="(v: 'L' | 'P' | null) => set('lp', v ?? null)" />
      <v-select :model-value="modelValue.levels" :items="levelItems" :label="t('anagrafiche.listini.f_level')"
        multiple density="compact" variant="outlined" hide-details clearable class="cm-filter-narrow"
        @update:model-value="(v: number[] | null) => set('levels', v ?? [])" />
      <v-select :model-value="modelValue.priorities" :items="priorityItems" :label="t('anagrafiche.listini.f_priority')"
        multiple density="compact" variant="outlined" hide-details clearable class="cm-filter-narrow"
        @update:model-value="(v: string[] | null) => set('priorities', v ?? [])" />
    </div>

    <div class="d-flex align-center flex-wrap mt-3" style="gap: 12px;">
      <v-btn-toggle
        :model-value="modelValue.status"
        mandatory density="compact" variant="outlined" color="primary"
        @update:model-value="(v: StatusFilter) => set('status', v)"
      >
        <v-btn v-for="s in STATUSES" :key="s" :value="s" size="small" :data-testid="`f-status-${s}`">
          {{ t(`anagrafiche.listini.status_${s}`) }} ({{ counts[s] }})
        </v-btn>
      </v-btn-toggle>

      <v-btn
        size="small" variant="text" :prepend-icon="mdiTune" :aria-expanded="advanced"
        data-testid="f-advanced-toggle" @click="advanced = !advanced"
      >
        {{ t('anagrafiche.listini.advanced') }}<template v-if="advancedCount"> ({{ advancedCount }})</template>
      </v-btn>

      <v-menu :close-on-content-click="false">
        <template #activator="{ props: activator }">
          <v-btn v-bind="activator" size="small" variant="text" :prepend-icon="mdiBookmarkOutline" data-testid="f-views">
            {{ t('anagrafiche.listini.views') }}
          </v-btn>
        </template>
        <v-list density="compact" min-width="260">
          <v-list-item v-if="!views.length">
            <v-list-item-subtitle>{{ t('anagrafiche.listini.views_empty') }}</v-list-item-subtitle>
          </v-list-item>
          <v-list-item v-for="view in views" :key="view.name" :title="view.name" @click="applyView(view)">
            <template #append>
              <v-btn size="x-small" variant="text" :icon="mdiPencil" :title="t('anagrafiche.listini.view_rename')"
                @click.stop="openName(view.name)" />
              <v-btn size="x-small" variant="text" :icon="mdiDelete" :title="t('common.delete')"
                @click.stop="views = removeView(views, view.name)" />
            </template>
          </v-list-item>
          <v-divider />
          <v-list-item :disabled="!chips.length" :title="t('anagrafiche.listini.view_save')"
            :prepend-icon="mdiContentSave" data-testid="f-view-save" @click="openName(null)" />
        </v-list>
      </v-menu>

      <v-spacer />
      <span class="text-caption text-medium-emphasis" data-testid="f-count">
        {{ t('anagrafiche.listini.count', { shown, total: rows.length }) }}
      </span>
    </div>

    <!-- Panel de filtros avanzados -->
    <v-card v-if="advanced" variant="outlined" class="pa-3 mt-2" data-testid="f-advanced">
      <div class="cm-filters">
        <v-select :model-value="modelValue.listini" :items="listinoOptions" :label="t('anagrafiche.listini.f_listino')"
          multiple density="compact" variant="outlined" hide-details clearable class="cm-filter-search"
          @update:model-value="(v: string[] | null) => set('listini', v ?? [])" />
        <v-select v-if="carrierItems.length" :model-value="modelValue.carriers" :items="carrierItems"
          :label="t('anagrafiche.listini.f_carrier')" multiple density="compact" variant="outlined" hide-details clearable
          class="cm-filter-search" data-testid="f-carriers"
          @update:model-value="(v: number[] | null) => set('carriers', v ?? [])" />
        <v-select :model-value="modelValue.origin" :items="originItems" :label="t('anagrafiche.listini.f_origin')"
          density="compact" variant="outlined" hide-details clearable class="cm-filter-narrow"
          @update:model-value="(v: 'own' | 'inherited' | null) => set('origin', v ?? null)" />
        <v-text-field
          v-for="r in RANGES" :key="r.key"
          :model-value="modelValue[r.key]"
          :label="t(`anagrafiche.listini.${r.label}`)"
          type="number" density="compact" variant="outlined" hide-details clearable class="cm-filter-narrow"
          :data-testid="`f-${r.key}`"
          @update:model-value="(v: string | null) => set(r.key, toNumber(v))"
        />
        <v-checkbox :model-value="modelValue.broken" :label="t('anagrafiche.listini.f_broken')"
          density="compact" hide-details @update:model-value="(v: boolean | null) => set('broken', Boolean(v))" />
      </div>
    </v-card>

    <!-- Una etiqueta por filtro activo -->
    <div v-if="chips.length" class="d-flex align-center flex-wrap mt-2" style="gap: 6px;" data-testid="f-chips">
      <v-chip v-for="chip in chips" :key="chip.id" size="small" variant="tonal" closable @click:close="chip.remove()">
        {{ chip.label }}
      </v-chip>
      <v-btn size="x-small" variant="text" data-testid="f-clear" @click="emit('update:modelValue', emptyFilters())">
        {{ t('anagrafiche.listini.clear_filters') }}
      </v-btn>
    </div>

    <v-dialog v-model="nameOpen" max-width="420">
      <v-card>
        <v-card-title>{{ t(renaming ? 'anagrafiche.listini.view_rename' : 'anagrafiche.listini.view_save') }}</v-card-title>
        <v-card-text>
          <v-text-field v-model="viewName" :label="t('anagrafiche.listini.view_name')" maxlength="60"
            variant="outlined" density="compact" autofocus hide-details @keyup.enter="confirmName" />
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="nameOpen = false">{{ t('common.cancel') }}</v-btn>
          <v-btn color="primary" variant="flat" :disabled="!viewName.trim()" data-testid="f-view-confirm" @click="confirmName">
            {{ t('common.save') }}
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { mdiMagnify, mdiTune, mdiBookmarkOutline, mdiPencil, mdiDelete, mdiContentSave } from '@mdi/js';
import {
  emptyFilters, listinoKey, listinoKeyLabel, statusCounts,
  type ServiceFilters, type StatusFilter,
} from '../services/serviceConfigFilters';
import { loadViews, saveView, renameView, removeView, viewFilters, type SavedView } from '../services/serviceConfigViews';
import type { ServiceConfigRow } from '../services/serviceConfig.service';

const props = defineProps<{ modelValue: ServiceFilters; rows: ServiceConfigRow[]; shown: number }>();
const emit = defineEmits<{ 'update:modelValue': [value: ServiceFilters] }>();
const { t } = useI18n();

const STATUSES: StatusFilter[] = ['all', 'active', 'blocked'];
type RangeKey = 'fuelMin' | 'fuelMax' | 'coefMin' | 'coefMax';
const RANGES: { key: RangeKey; label: string }[] = [
  { key: 'fuelMin', label: 'f_fuel_min' },
  { key: 'fuelMax', label: 'f_fuel_max' },
  { key: 'coefMin', label: 'f_coef_min' },
  { key: 'coefMax', label: 'f_coef_max' },
];

function set<K extends keyof ServiceFilters>(key: K, value: ServiceFilters[K]): void {
  emit('update:modelValue', { ...props.modelValue, [key]: value });
}
function toNumber(v: string | null): number | null {
  const n = Number(v);
  return v === null || v === '' || !Number.isFinite(n) ? null : n;
}

const counts = computed(() => statusCounts(props.rows, props.modelValue));

const unique = (values: (string | undefined)[]) => Array.from(new Set(values.filter(Boolean) as string[])).sort();
const countryItems = computed(() => unique(props.rows.map((r) => r.servizio_paese)));
const typeItems = computed(() => unique(['EXP', 'AIR', 'SEA', ...props.rows.map((r) => r.servizio_tipo)]));
const importItems = computed(() => [
  { title: t('common.yes'), value: 'S' },
  { title: t('common.no'), value: 'N' },
]);
const lpItems = computed(() => [
  { title: t('anagrafiche.listini.lst'), value: 'L' },
  { title: t('anagrafiche.listini.profit'), value: 'P' },
]);
// Level: Special(-1) / Blocked(0) / 1..10 (paridad listy_level)
const levelItems = computed(() => [
  { title: t('anagrafiche.listini.level_special'), value: -1 },
  { title: t('anagrafiche.listini.level_blocked'), value: 0 },
  ...Array.from({ length: 10 }, (_, i) => ({ title: `${t('anagrafiche.listini.level')} ${i + 1}`, value: i + 1 })),
]);
const priorityItems = computed(() => [
  { title: t('anagrafiche.listini.prio_s'), value: 'S' },
  { title: t('anagrafiche.listini.prio_n'), value: 'N' },
  { title: t('anagrafiche.listini.prio_e'), value: 'E' },
]);
const listinoLabelFor = (key: string) => listinoKeyLabel(key, t('anagrafiche.listini.base_price') as string);
const listinoOptions = computed(() =>
  unique(props.rows.map(listinoKey)).map((value) => ({ value, title: listinoLabelFor(value) })),
);
const carrierItems = computed(() => {
  const names = new Map(props.rows.flatMap((r) => r.carriers ?? []).map((c) => [c.id, c.name]));
  return Array.from(names, ([value, title]) => ({ value, title })).sort((a, b) => a.title.localeCompare(b.title));
});
const originItems = computed(() => [
  { title: t('anagrafiche.listini.origin_own'), value: 'own' },
  { title: t('anagrafiche.listini.origin_inherited'), value: 'inherited' },
]);

// ── Panel avanzado ──
const advancedCount = computed(() => {
  const f = props.modelValue;
  return [
    f.listini.length > 0, f.carriers.length > 0, f.origin !== null, f.broken,
    f.fuelMin !== null, f.fuelMax !== null, f.coefMin !== null, f.coefMax !== null,
  ].filter(Boolean).length;
});
// Si la dirección ya trae filtros avanzados, el panel se abre para que se vean.
const advanced = ref(advancedCount.value > 0);

// ── Etiquetas ──
interface Chip { id: string; label: string; remove: () => void }
const chips = computed<Chip[]>(() => {
  const f = props.modelValue;
  const out: Chip[] = [];
  const add = (id: string, label: string, remove: () => void) => out.push({ id, label, remove });
  const title = (items: { title: string; value: unknown }[], v: unknown) =>
    items.find((i) => i.value === v)?.title ?? String(v);
  const named = (key: string, value: string) => `${t(`anagrafiche.listini.${key}`)}: ${value}`;
  const many = <K extends 'countries' | 'types' | 'levels' | 'priorities' | 'listini' | 'carriers'>(
    key: K, label: (v: ServiceFilters[K][number]) => string,
  ) => {
    for (const v of f[key]) {
      add(`${key}:${v}`, label(v), () => set(key, (f[key] as (string | number)[]).filter((x) => x !== v) as ServiceFilters[K]));
    }
  };

  if (f.search) add('search', `«${f.search}»`, () => set('search', ''));
  if (f.status !== 'all') add('status', t(`anagrafiche.listini.status_${f.status}`), () => set('status', 'all'));
  many('countries', (v) => named('f_paese', v));
  many('types', (v) => named('f_tipo_srv', v));
  if (f.imp) add('imp', named('f_import', title(importItems.value, f.imp)), () => set('imp', null));
  if (f.lp) add('lp', named('f_lp', title(lpItems.value, f.lp)), () => set('lp', null));
  many('levels', (v) => named('f_level', title(levelItems.value, v)));
  many('priorities', (v) => named('f_priority', title(priorityItems.value, v)));
  many('listini', (v) => named('f_listino', listinoLabelFor(v)));
  if (carrierItems.value.length) many('carriers', (v) => named('f_carrier', title(carrierItems.value, v)));
  if (f.origin) add('origin', named('f_origin', title(originItems.value, f.origin)), () => set('origin', null));
  if (f.broken) add('broken', t('anagrafiche.listini.f_broken'), () => set('broken', false));
  for (const r of RANGES) {
    if (f[r.key] !== null) add(r.key, named(r.label, String(f[r.key])), () => set(r.key, null));
  }
  return out;
});

// ── Vistas guardadas ──
const views = ref<SavedView[]>(loadViews());
const nameOpen = ref(false);
const viewName = ref('');
const renaming = ref<string | null>(null);

function openName(current: string | null): void {
  renaming.value = current;
  viewName.value = current ?? '';
  nameOpen.value = true;
}
function confirmName(): void {
  if (!viewName.value.trim()) return;
  views.value = renaming.value
    ? renameView(views.value, renaming.value, viewName.value)
    : saveView(views.value, viewName.value, props.modelValue);
  nameOpen.value = false;
}
function applyView(view: SavedView): void {
  const next = viewFilters(view);
  emit('update:modelValue', next);
}
</script>

<style scoped>
.cm-filter-search {
  flex: 1 1 240px;
  min-width: 220px;
}
.cm-filter-narrow {
  flex: 0 1 160px;
  min-width: 140px;
}
</style>
