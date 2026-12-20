<template>
  <v-expansion-panels v-model="open" multiple variant="accordion" class="cm-sections">
    <v-expansion-panel v-for="g in visibleGroups" :key="g" :value="g">
      <v-expansion-panel-title>
        <span class="font-weight-medium">{{ t(`carrier_services.grp.${g}`) }}</span>
        <span class="cm-cell-hint ml-2">({{ fieldsFor(g).length }})</span>
      </v-expansion-panel-title>
      <v-expansion-panel-text>
        <p v-if="g === 'goods'" class="cm-cell-hint mb-3">{{ t('carrier_services.grp_hint.goods') }}</p>
        <p v-if="g === 'country_supplements'" class="cm-cell-hint mb-3">{{ t('carrier_services.grp_hint.country_supplements') }}</p>
        <p v-if="g === 'max_dimensions'" class="cm-cell-hint mb-3">{{ t('carrier_services.grp_hint.max_dimensions') }}</p>

        <!-- Edición -->
        <div v-if="editing" class="cm-grid">
          <template v-for="f in fieldsFor(g)" :key="f.key">
            <v-switch
              v-if="f.kind === 'switch'"
              :model-value="value(f) === 'S'"
              :label="label(f)"
              :disabled="f.ownOnly && !isOwn"
              :hint="f.ownOnly && !isOwn ? t('carrier_services.own_only') : undefined"
              :persistent-hint="!!(f.ownOnly && !isOwn)"
              color="primary"
              density="compact"
              hide-details="auto"
              inset
              @update:model-value="(v: boolean | null) => emit('change', f.key, v ? 'S' : 'N')"
            />
            <v-select
              v-else-if="f.kind === 'select' || f.kind === 'tri'"
              :model-value="String(value(f))"
              :items="optionItems(f)"
              item-title="title"
              item-value="value"
              :label="label(f)"
              density="compact"
              @update:model-value="(v: string) => emit('change', f.key, f.key === 'livello' ? Number(v) : v)"
            />
            <v-select
              v-else-if="f.kind === 'ref'"
              :model-value="Number(value(f)) || 0"
              :items="refOptions(f)"
              item-title="title"
              item-value="value"
              :label="label(f)"
              density="compact"
              @update:model-value="(v: number) => emit('change', f.key, v)"
            />
            <v-select
              v-else-if="f.kind === 'group'"
              :model-value="Number(value(f)) || 0"
              :items="groupItems"
              item-title="title"
              item-value="value"
              :label="label(f)"
              density="compact"
              @update:model-value="(v: number) => emit('change', f.key, v)"
            />
            <v-textarea
              v-else-if="f.kind === 'text'"
              :model-value="String(value(f) ?? '')"
              :label="label(f)"
              rows="2"
              auto-grow
              density="compact"
              @update:model-value="(v: string) => emit('change', f.key, v)"
            />
            <v-text-field
              v-else
              :model-value="value(f)"
              :label="label(f)"
              :type="'number'"
              :step="f.kind === 'float' ? '0.01' : '1'"
              density="compact"
              @update:model-value="(v: string) => emit('change', f.key, v === '' ? 0 : Number(v))"
            />
          </template>
        </div>

        <!-- Lectura -->
        <div v-else class="cm-info-grid">
          <div v-for="f in fieldsFor(g)" :key="f.key">
            <span class="cm-cell-hint">{{ label(f) }}:</span> {{ display(f) }}
          </div>
        </div>
      </v-expansion-panel-text>
    </v-expansion-panel>
  </v-expansion-panels>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { isFieldHidden, refItems } from '../services/serviceFormRules';
import type { CarrierService } from '../services/supplierService.service';
import {
  SERVICE_FIELD_GROUPS,
  SERVICE_FIELDS,
  defaultValue,
  type ServiceFieldDef,
  type ServiceFieldGroup,
} from '../services/serviceFields';

interface Props {
  /** Valores actuales de los campos (los que no vengan se muestran con el valor por defecto de la tabla). */
  values: Record<string, unknown>;
  editing?: boolean;
  /** El servicio es propio de TMWE (id_fornitore = 1). */
  isOwn?: boolean;
  /** Grupos de países para los suplementos geográficos: [{ id, nome }]. */
  countryGroups?: Array<{ id: number; nome: string }>;
  /** Todos los servicios (para los selectores de variante, zona por API, recogida y entrega). */
  services?: CarrierService[];
  /** Id del servicio que se muestra (0 si todavía no existe). */
  serviceId?: number;
  /** Proveedor del servicio. */
  fornitoreId?: number;
}
const props = withDefaults(defineProps<Props>(), { editing: false, isOwn: false, countryGroups: () => [], services: () => [], serviceId: 0, fornitoreId: 0 });
const emit = defineEmits<{ (e: 'change', key: string, value: string | number): void }>();

const { t } = useI18n();
const open = ref<ServiceFieldGroup[]>(['identification']);

const visibleGroups = computed(() => SERVICE_FIELD_GROUPS);

function carriage(): string {
  return String(props.values.anche_bancali ?? 'N');
}

function zoneMode(): string {
  return String(props.values.zone_subzone ?? 'ZON');
}

function fieldsFor(g: ServiceFieldDef['group']): ServiceFieldDef[] {
  const ctx = { own: props.isOwn, zoneMode: zoneMode() };
  return SERVICE_FIELDS.filter((f) => f.group === g && (!f.whenCarriage || f.whenCarriage.includes(carriage())) && !isFieldHidden(f.key, ctx));
}

/** Selector de un campo que apunta a otro servicio: 0 = no previsto y, en recogida/entrega, -1 = es ese tipo de servicio. */
function refOptions(f: ServiceFieldDef): Array<{ title: string; value: number }> {
  const type = f.refType ?? 'variant';
  const head = [{ title: t(`carrier_services.opt.ref.none_${type}`), value: 0 }];
  if (type === 'pickup' || type === 'delivery') head.push({ title: t(`carrier_services.opt.ref.is_${type}`), value: -1 });
  const items = refItems(type, { id: props.serviceId, id_fornitore: props.fornitoreId, zoneMode: zoneMode() }, props.services);
  const current = Number(props.values[f.key] ?? 0);
  if (current > 0 && !items.some((i) => i.value === current)) items.push({ title: `#${current}`, value: current });
  return [...head, ...items];
}

function value(f: ServiceFieldDef): unknown {
  const v = props.values[f.key];
  return v === undefined || v === null || v === '' ? (f.kind === 'text' ? '' : defaultValue(f)) : v;
}

function label(f: ServiceFieldDef): string {
  const m = /^spp(\d+)_(from|to)$/.exec(f.key);
  if (m) {
    return `${t(`carrier_services.spp_name.${m[1]}`)} · ${t(`carrier_services.fld.spp_${m[2]}`)}`;
  }
  const base = t(`carrier_services.fld.${f.key}`);
  return f.price ? `${base} *` : base;
}

function optionItems(f: ServiceFieldDef): Array<{ title: string; value: string }> {
  if (f.kind === 'tri') {
    return ['A', 'S', 'N'].map((v) => ({ title: t(`carrier_services.opt.tri.${v}`), value: v }));
  }
  return (f.options ?? []).map((v) => ({ title: t(`carrier_services.opt.${f.key}.${v}`), value: v }));
}

const groupItems = computed(() => [
  { title: t('carrier_services.opt.group_none'), value: 0 },
  ...props.countryGroups.map((g) => ({ title: g.nome, value: g.id })),
]);

function display(f: ServiceFieldDef): string {
  const v = value(f);
  if (f.kind === 'ref') return refOptions(f).find((o) => o.value === Number(v))?.title ?? String(v);
  if (f.kind === 'switch') return v === 'S' ? t('carrier_services.opt.yes') : t('carrier_services.opt.no');
  if (f.kind === 'tri') return t(`carrier_services.opt.tri.${String(v)}`);
  if (f.kind === 'select') return t(`carrier_services.opt.${f.key}.${String(v)}`);
  if (f.kind === 'group') {
    const id = Number(v) || 0;
    return id === 0 ? t('carrier_services.opt.group_none') : (props.countryGroups.find((g) => g.id === id)?.nome ?? `#${id}`);
  }
  if (f.kind === 'text') return String(v) || '—';
  return String(v);
}
</script>
