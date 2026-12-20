<template>
  <!-- Edición múltiple -->
  <v-dialog :model-value="mode === 'edit'" max-width="820" scrollable @update:model-value="close">
    <v-card>
      <v-card-title>{{ t('carrier_services.bulk.edit_title', { n: ids.length }) }}</v-card-title>
      <v-card-text>
        <p class="cm-cell-hint mb-3">{{ t('carrier_services.bulk.edit_hint') }}</p>
        <v-autocomplete
          v-model="chosen"
          :items="fieldItems"
          item-title="title"
          item-value="value"
          :label="t('carrier_services.bulk.fields')"
          multiple
          chips
          closable-chips
          density="compact"
        />
        <div class="cm-grid mt-2">
          <template v-for="d in chosenDefs" :key="d.key">
            <v-switch
              v-if="d.kind === 'switch'"
              :model-value="values[d.key] === 'S'"
              :label="d.label"
              color="primary"
              density="compact"
              hide-details
              inset
              @update:model-value="(v: boolean | null) => (values[d.key] = v ? 'S' : 'N')"
            />
            <v-select
              v-else-if="d.kind === 'select'"
              v-model="values[d.key]"
              :items="d.items"
              item-title="title"
              item-value="value"
              :label="d.label"
              density="compact"
              hide-details
            />
            <v-text-field
              v-else-if="d.kind === 'text'"
              v-model="values[d.key]"
              :label="d.label"
              density="compact"
              hide-details
            />
            <v-text-field
              v-else
              v-model.number="values[d.key]"
              type="number"
              :step="d.kind === 'float' ? '0.01' : '1'"
              :label="d.label"
              density="compact"
              hide-details
            />
          </template>
        </div>
        <v-alert v-if="error" type="error" variant="tonal" density="compact" class="mt-3">{{ error }}</v-alert>
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn variant="text" @click="close">{{ t('common.cancel') }}</v-btn>
        <v-btn color="primary" variant="flat" :loading="busy" :disabled="!chosen.length" @click="applyEdit">
          {{ t('carrier_services.bulk.apply') }}
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>

  <!-- Copiar ajustes -->
  <v-dialog :model-value="mode === 'copy'" max-width="640" @update:model-value="close">
    <v-card>
      <v-card-title>{{ t('carrier_services.bulk.copy_title', { n: ids.length }) }}</v-card-title>
      <v-card-text>
        <p class="cm-cell-hint mb-3">{{ t('carrier_services.bulk.copy_hint') }}</p>
        <CmSupplierServiceAutocomplete v-model="sourceId" :label="t('carrier_services.bulk.source')" :clearable="false" class="mb-3" />
        <v-checkbox
          v-for="b in COPY_BLOCKS"
          :key="b"
          v-model="blocks"
          :value="b"
          :label="t(`carrier_services.bulk.block_${b}`)"
          density="compact"
          hide-details
        />
        <v-alert v-if="sourceId && ids.includes(sourceId)" type="info" variant="tonal" density="compact" class="mt-3">
          {{ t('carrier_services.bulk.copy_self') }}
        </v-alert>
        <v-alert v-if="error" type="error" variant="tonal" density="compact" class="mt-3">{{ error }}</v-alert>
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn variant="text" @click="close">{{ t('common.cancel') }}</v-btn>
        <v-btn color="primary" variant="flat" :loading="busy" :disabled="!sourceId || !blocks.length" @click="applyCopy">
          {{ t('carrier_services.bulk.copy_apply') }}
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import CmSupplierServiceAutocomplete from './CmSupplierServiceAutocomplete.vue';
import { COPY_BLOCKS, SERVICE_FIELDS, isMassEditable, type ServiceFieldDef } from '../services/serviceFields';
import { supplierServiceService } from '../services/supplierService.service';

interface Props {
  mode: 'edit' | 'copy' | null;
  ids: number[];
  countryGroups?: Array<{ id: number; nome: string }>;
}
const props = withDefaults(defineProps<Props>(), { countryGroups: () => [] });
const emit = defineEmits<{
  (e: 'update:mode', v: 'edit' | 'copy' | null): void;
  (e: 'done', summary: string): void;
}>();

const { t } = useI18n();

interface Def {
  key: string;
  label: string;
  kind: 'switch' | 'select' | 'int' | 'float' | 'text';
  items?: Array<{ title: string; value: string | number }>;
  price?: boolean;
}

const basicDefs = computed<Def[]>(() => [
  { key: 'tipo', label: t('carrier_services.f_type'), kind: 'select', items: [
    { title: t('carrier_services.type_exp'), value: 'EXP' }, { title: t('carrier_services.type_air'), value: 'AIR' }, { title: t('carrier_services.type_sea'), value: 'SEA' }] },
  { key: 'way', label: t('carrier_services.f_way'), kind: 'select', items: [
    { title: t('carrier_services.way_air'), value: 'A' }, { title: t('carrier_services.way_ground'), value: 'T' }] },
  { key: 'geozona', label: t('carrier_services.f_geozone'), kind: 'select', items: ['IT', 'CE', 'EX', 'NA'].map((v) => ({ title: t(`carrier_services.geo_${v.toLowerCase()}`), value: v })) },
  { key: 'prioritario', label: t('carrier_services.f_priority'), kind: 'select', items: [
    { title: t('carrier_services.prio_normal'), value: 'N' }, { title: t('carrier_services.prio_priority'), value: 'S' },
    { title: t('carrier_services.prio_economy'), value: 'E' }, { title: t('carrier_services.prio_charter'), value: 'C' }] },
  { key: 'tempi', label: t('carrier_services.f_transit_days'), kind: 'int' },
  { key: 'ore', label: t('carrier_services.f_cutoff_hour'), kind: 'int' },
  { key: 'coefficiente', label: t('carrier_services.f_coefficient'), kind: 'float', price: true },
  { key: 'fuel_surc', label: t('carrier_services.f_fuel_surcharge'), kind: 'float', price: true },
  { key: 'zone_dist_km', label: t('carrier_services.km_enable'), kind: 'switch' },
  { key: 'zone_km_fasce', label: t('carrier_services.km_fasce'), kind: 'text' },
  { key: 'zone_km_moltipl', label: t('carrier_services.km_moltipl'), kind: 'switch' },
  { key: 'zone_km_duplica', label: t('carrier_services.km_duplica'), kind: 'switch' },
  { key: 'zone_km_daqui', label: t('carrier_services.km_daqui'), kind: 'text' },
]);

function fromField(f: ServiceFieldDef): Def {
  const m = /^spp(\d+)_(from|to)$/.exec(f.key);
  const label = m
    ? `${t(`carrier_services.spp_name.${m[1]}`)} · ${t(`carrier_services.fld.spp_${m[2]}`)}`
    : t(`carrier_services.fld.${f.key}`);
  const base = { key: f.key, label: f.price ? `${label} *` : label };
  if (f.kind === 'switch') return { ...base, kind: 'switch' };
  if (f.kind === 'tri') {
    return { ...base, kind: 'select', items: ['A', 'S', 'N'].map((v) => ({ title: t(`carrier_services.opt.tri.${v}`), value: v })) };
  }
  if (f.kind === 'select') {
    return { ...base, kind: 'select', items: (f.options ?? []).map((v) => ({ title: t(`carrier_services.opt.${f.key}.${v}`), value: f.key === 'livello' ? Number(v) : v })) };
  }
  if (f.kind === 'group') {
    return { ...base, kind: 'select', items: [{ title: t('carrier_services.opt.group_none'), value: 0 }, ...props.countryGroups.map((g) => ({ title: g.nome, value: g.id }))] };
  }
  return { ...base, kind: f.kind === 'float' ? 'float' : 'int' };
}

const allDefs = computed<Def[]>(() => [...basicDefs.value, ...SERVICE_FIELDS.filter(isMassEditable).map(fromField)]);
const fieldItems = computed(() => allDefs.value.map((d) => ({ title: d.label, value: d.key })));

const chosen = ref<string[]>([]);
const values = reactive<Record<string, string | number>>({});
const chosenDefs = computed(() => allDefs.value.filter((d) => chosen.value.includes(d.key)));
const sourceId = ref<number | null>(null);
const blocks = ref<string[]>([]);
const busy = ref(false);
const error = ref<string | null>(null);

watch(
  () => props.mode,
  () => {
    chosen.value = [];
    Object.keys(values).forEach((k) => delete values[k]);
    sourceId.value = null;
    blocks.value = [];
    error.value = null;
  },
);
watch(chosen, (keys) => {
  for (const d of allDefs.value) {
    if (keys.includes(d.key) && values[d.key] === undefined) {
      values[d.key] = d.kind === 'switch' ? 'N' : d.kind === 'select' ? (d.items?.[0]?.value ?? '') : d.kind === 'text' ? '' : 0;
    }
  }
});

function close(): void {
  emit('update:mode', null);
}

function summary(r: { updated?: number[]; unchanged?: number[]; skipped?: number[]; copied?: number[]; supplements?: number }): string {
  return t('carrier_services.bulk.result', {
    done: (r.updated ?? r.copied ?? []).length,
    same: (r.unchanged ?? []).length,
    skipped: (r.skipped ?? []).length,
  });
}

async function applyEdit(): Promise<void> {
  busy.value = true;
  error.value = null;
  try {
    const fields: Record<string, string | number> = {};
    for (const k of chosen.value) fields[k] = values[k];
    const r = await supplierServiceService.bulkUpdate(props.ids, fields);
    emit('done', summary(r));
    close();
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  } finally {
    busy.value = false;
  }
}

async function applyCopy(): Promise<void> {
  if (!sourceId.value) return;
  busy.value = true;
  error.value = null;
  try {
    const r = await supplierServiceService.copySettings(sourceId.value, props.ids, blocks.value);
    emit('done', summary(r));
    close();
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  } finally {
    busy.value = false;
  }
}
</script>
