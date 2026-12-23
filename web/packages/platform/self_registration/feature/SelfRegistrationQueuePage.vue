<template>
  <div class="sr-page">
    <CmSectionHeader :title="t('self_registration.queue.title')" :subtitle="t('self_registration.queue.subtitle')">
      <template #actions>
        <v-btn variant="text" size="small" :prepend-icon="mdiRefresh" :loading="loading" data-testid="sr-reload" @click="reload">
          {{ t('self_registration.queue.reload') }}
        </v-btn>
      </template>
    </CmSectionHeader>

    <div class="sr-chips" role="group" :aria-label="t('self_registration.queue.filter_status')" data-testid="sr-status-chips">
      <v-chip
        v-for="c in chips"
        :key="c.key"
        :color="c.color"
        :variant="isChipActive(c.key) ? 'flat' : 'tonal'"
        size="default"
        filter
        :model-value="isChipActive(c.key)"
        :data-testid="`sr-chip-${c.key}`"
        @click="selectChip(c.key)"
      >
        {{ c.label }}
        <span v-if="c.count !== null" class="sr-chip-count">{{ c.count }}</span>
      </v-chip>
    </div>

    <div class="sr-filters">
      <v-text-field
        v-model="dateFrom"
        type="date"
        :label="t('self_registration.queue.filter_date_from')"
        density="compact"
        variant="outlined"
        hide-details
        clearable
        class="sr-filter-date"
      />
      <v-text-field
        v-model="dateTo"
        type="date"
        :label="t('self_registration.queue.filter_date_to')"
        density="compact"
        variant="outlined"
        hide-details
        clearable
        class="sr-filter-date"
      />
      <v-text-field
        v-model="search"
        :label="t('self_registration.queue.filter_search')"
        :prepend-inner-icon="mdiMagnify"
        density="compact"
        variant="outlined"
        hide-details
        clearable
        class="sr-filter-search"
        data-testid="sr-filter-search"
      />
      <div v-if="isTmwe" class="sr-filter-titolare">
        <CmAnagraficaAutocomplete v-model="titolareId" :label="t('self_registration.queue.filter_titolare')" />
      </div>
      <v-btn v-if="hasFilters" variant="text" size="small" data-testid="sr-filters-clear" @click="clearFilters">
        {{ t('self_registration.queue.filters_clear') }}
      </v-btn>
    </div>

    <v-alert v-if="loadError" type="error" variant="tonal" class="mb-4" data-testid="sr-load-error">{{ loadError }}</v-alert>

    <div v-if="selected.length > 0" class="sr-bulk-bar" data-testid="sr-bulk-bar">
      <span class="font-weight-medium">{{ t('self_registration.queue.bulk.selected', { n: selected.length }) }}</span>
      <v-btn variant="text" size="small" @click="selected = []">{{ t('self_registration.queue.bulk.clear') }}</v-btn>
      <v-spacer />
      <v-btn
        color="error"
        variant="outlined"
        size="small"
        :prepend-icon="mdiClose"
        :disabled="bulkRun.busy.value"
        data-testid="sr-bulk-reject"
        @click="openBulkReject"
      >
        {{ t('self_registration.queue.bulk.reject') }}
      </v-btn>
      <v-btn
        color="primary"
        variant="flat"
        size="small"
        :prepend-icon="mdiCheck"
        :loading="bulkRun.busy.value"
        data-testid="sr-bulk-approve"
        @click="runBulkApprove"
      >
        {{ t('self_registration.queue.bulk.approve') }}
      </v-btn>
    </div>

    <v-card variant="outlined">
      <v-table density="compact" hover data-testid="sr-table">
        <thead>
          <tr>
            <th class="sr-check-col">
              <v-checkbox-btn
                :model-value="allSelectableChecked"
                :indeterminate="someSelectableChecked && !allSelectableChecked"
                :disabled="selectableItems.length === 0"
                data-testid="sr-select-all"
                @click.stop="toggleSelectAll"
              />
            </th>
            <th v-for="col in columns" :key="col.key" :class="col.cls" :aria-sort="ariaSort(col)">
              <button
                v-if="col.sort"
                type="button"
                class="sr-sort"
                :data-testid="`sr-sort-${col.sort}`"
                @click="toggleSort(col.sort)"
              >
                {{ col.label }}
                <v-icon size="14" :icon="sortIcon(col)" />
              </button>
              <template v-else>{{ col.label }}</template>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="!loading && items.length === 0">
            <td :colspan="columns.length + 1" class="text-center sr-muted py-6">{{ t('self_registration.queue.empty') }}</td>
          </tr>
          <tr
            v-for="r in items"
            :key="r.id"
            class="sr-row"
            :data-testid="`sr-row-${r.id}`"
            tabindex="0"
            @click="open(r)"
            @keydown.enter="open(r)"
          >
            <td class="sr-check-col" @click.stop>
              <v-checkbox-btn
                :model-value="isSelected(r)"
                :disabled="r.status !== 'verified'"
                :title="r.status !== 'verified' ? t('self_registration.queue.bulk.not_decidable') : undefined"
                :data-testid="`sr-select-${r.id}`"
                @update:model-value="(v) => toggleRow(r, v)"
              />
            </td>
            <td class="sr-mono">{{ r.id }}</td>
            <td class="sr-nowrap">{{ formatDateTime(r.created_at, locale) }}</td>
            <td v-if="isTmwe" class="sr-hide-md">{{ r.titolare_name || r.id_anagr_titolare }}</td>
            <td class="font-weight-medium">{{ r.company_name || '—' }}</td>
            <td>{{ [r.first_name, r.last_name].filter(Boolean).join(' ') || '—' }}</td>
            <td class="sr-email">{{ r.email }}</td>
            <td class="sr-hide-md">{{ r.country_iso || '—' }}</td>
            <td class="sr-mono sr-hide-md">{{ r.vat_number || '—' }}</td>
            <td class="sr-hide-lg sr-nowrap">{{ [r.channel, (r.language || '').toUpperCase()].filter(Boolean).join(' · ') || '—' }}</td>
            <td class="sr-hide-md sr-nowrap" @click.stop>
              <router-link
                v-if="r.id_anagrafica"
                :to="{ name: 'anagrafica-detail', params: { id: String(r.id_anagrafica) } }"
                class="sr-mono"
                :title="t('self_registration.queue.open_customer')"
                :data-testid="`sr-customer-${r.id}`"
              >
                #{{ r.id_anagrafica }}
              </router-link>
              <span v-else class="sr-muted">—</span>
            </td>
            <td class="sr-hide-lg">
              <template v-if="r.reviewed_at">
                <div>{{ r.reviewed_by_name || (r.reviewed_by ? `#${r.reviewed_by}` : '—') }}</div>
                <div class="sr-muted sr-nowrap">{{ formatDateTime(r.reviewed_at, locale) }}</div>
              </template>
              <span v-else class="sr-muted">—</span>
            </td>
            <td class="sr-status-cell">
              <div class="sr-nowrap">
                <SelfRegistrationStatusChip :status="r.status" />
                <v-chip
                  v-if="isOverdue(r)"
                  size="x-small"
                  color="warning"
                  variant="tonal"
                  class="ml-1"
                  :title="t('self_registration.queue.overdue_hint', { hours: hoursSince(r.verified_at) ?? 0 })"
                >
                  {{ t('self_registration.queue.overdue') }}
                </v-chip>
              </div>
              <div v-if="r.status === 'blocked_config'" class="sr-blocked" :data-testid="`sr-blocked-${r.id}`" @click.stop>
                <strong>{{ t('self_registration.queue.blocked_title') }}:</strong>
                {{ r.blocked_reason || '—' }}
                <router-link :to="{ name: 'settings-self-registration-config' }">{{ t('self_registration.queue.blocked_cta') }}</router-link>
              </div>
            </td>
          </tr>
        </tbody>
      </v-table>
      <div class="sr-pager">
        <span class="sr-muted">{{ t('self_registration.queue.total', { n: total }) }}</span>
        <v-spacer />
        <v-pagination v-if="pages > 1" v-model="page" :length="pages" density="compact" total-visible="7" />
      </div>
    </v-card>

    <v-dialog v-model="bulkRejectOpen" max-width="600" persistent>
      <v-card data-testid="sr-bulk-reject-dialog">
        <v-card-title>{{ t('self_registration.queue.bulk.reject_dialog_title', { n: selected.length }) }}</v-card-title>
        <v-card-text>
          <v-alert type="warning" variant="tonal" density="compact" class="mb-4">{{ t('self_registration.reject.hint') }}</v-alert>
          <v-textarea
            v-model="bulkRejectNotes"
            :label="t('self_registration.reject.notes') + ' *'"
            :hint="t('self_registration.reject.notes_hint')"
            persistent-hint
            rows="3"
            auto-grow
            density="compact"
            class="mb-3"
            data-testid="sr-bulk-reject-notes"
          />
          <v-textarea
            v-model="bulkRejectMessage"
            :label="t('self_registration.reject.customer_message')"
            :hint="t('self_registration.reject.customer_message_hint')"
            persistent-hint
            rows="3"
            auto-grow
            counter="1000"
            density="compact"
          />
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="bulkRejectOpen = false">{{ t('self_registration.cancel') }}</v-btn>
          <v-btn
            color="error"
            variant="flat"
            :disabled="!bulkRejectNotes.trim()"
            data-testid="sr-bulk-reject-confirm"
            @click="runBulkReject"
          >
            {{ t('self_registration.queue.bulk.reject') }}
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';
import { mdiArrowDown, mdiArrowUp, mdiCheck, mdiClose, mdiMagnify, mdiRefresh, mdiUnfoldMoreHorizontal } from '@mdi/js';
import CmSectionHeader from '../../anagrafiche/components/CmSectionHeader.vue';
import CmAnagraficaAutocomplete from '../../listini/components/CmAnagraficaAutocomplete.vue';
import { useAnagraficaContext } from '../../anagrafiche/composables/useAnagraficaContext';
import { useDebouncedCallback } from '../../anagrafiche/composables/useDebouncedRef';
import { useConfirmStore } from '../../anagrafiche/stores/confirm.store';
import { useToastStore } from '../../anagrafiche/stores/toast.store';
import { useBulkRun } from '../../listing/useBulkRun';
import { localizedErrorText } from '../../utils/apiError';
import SelfRegistrationStatusChip from '../components/SelfRegistrationStatusChip.vue';
import {
  PENDING_ACTION,
  SELF_REGISTRATION_SORT_KEYS,
  SELF_REGISTRATION_STATUSES,
  formatDateTime,
  hoursSince,
  selfRegistrationService,
  type SelfRegistrationRow,
  type SelfRegistrationSortKey,
  type SelfRegistrationStatus,
} from '../services/selfRegistration.service';

/**
 * Cola de solicitudes de auto-registro de FindAir (Ajustes › Anagrafica). Cada partner ve solo las suyas (lo aplica
 * el api); TMWE ve todas y puede acotar por titular. Por defecto se muestran las que esperan decisión (`verified`).
 */
const PER_PAGE = 25;
/** Mismo umbral que el recordatorio del api (Self_Registration_Review_Service::REMINDER_HOURS). */
const REMINDER_HOURS = 48;

const { t, te, locale } = useI18n();
const router = useRouter();
const route = useRoute();
const { isTmwe } = useAnagraficaContext();

/** Valor del filtro de estado: un estado, el rápido `pending_action` o '' (todas las visibles por defecto). */
type StatusFilter = SelfRegistrationStatus | typeof PENDING_ACTION | '';
const DEFAULT_STATUS: StatusFilter = PENDING_ACTION;

function qs(key: string): string {
  const v = route.query[key];
  return typeof v === 'string' ? v : '';
}
function initialStatus(): StatusFilter {
  if (!('status' in route.query)) return DEFAULT_STATUS;
  const v = qs('status');
  return v === PENDING_ACTION || (SELF_REGISTRATION_STATUSES as readonly string[]).includes(v) ? (v as StatusFilter) : '';
}
const status = ref<StatusFilter>(initialStatus());
const dateFrom = ref<string | null>(qs('from') || null);
const dateTo = ref<string | null>(qs('to') || null);
const search = ref<string | null>(qs('q'));
const titolareId = ref<number | null>(Number(qs('titolare')) > 0 ? Number(qs('titolare')) : null);
const page = ref(Math.max(1, Number(qs('page')) || 1));
const sortKey = ref<SelfRegistrationSortKey | null>(
  (SELF_REGISTRATION_SORT_KEYS as readonly string[]).includes(qs('sort')) ? (qs('sort') as SelfRegistrationSortKey) : null,
);
const sortDir = ref<'asc' | 'desc'>(qs('dir') === 'asc' ? 'asc' : 'desc');

const items = ref<SelfRegistrationRow[]>([]);
const total = ref(0);
const counts = ref<Partial<Record<SelfRegistrationStatus, number>>>({});
const loading = ref(false);
const loadError = ref('');
const pages = computed(() => Math.max(1, Math.ceil(total.value / PER_PAGE)));

// ---- Chips de estado con contadores --------------------------------------------------------------------------------
const CHIP_COLORS: Record<string, string> = {
  [PENDING_ACTION]: 'primary',
  all: 'default',
  pending_verification: 'grey',
  verified: 'warning',
  approved: 'success',
  rejected: 'error',
  expired: 'grey',
  blocked_config: 'deep-orange',
};
function countOf(...keys: SelfRegistrationStatus[]): number {
  return keys.reduce((n, k) => n + (counts.value[k] ?? 0), 0);
}
const chips = computed(() => {
  const list: Array<{ key: string; label: string; count: number | null; color: string }> = [
    { key: PENDING_ACTION, label: t('self_registration.queue.quick.pending_action') as string, count: countOf('verified', 'blocked_config'), color: CHIP_COLORS[PENDING_ACTION] },
    { key: 'verified', label: t('self_registration.status.verified') as string, count: countOf('verified'), color: CHIP_COLORS.verified },
    { key: 'blocked_config', label: t('self_registration.status.blocked_config') as string, count: countOf('blocked_config'), color: CHIP_COLORS.blocked_config },
    { key: 'approved', label: t('self_registration.status.approved') as string, count: countOf('approved'), color: CHIP_COLORS.approved },
    { key: 'rejected', label: t('self_registration.status.rejected') as string, count: countOf('rejected'), color: CHIP_COLORS.rejected },
  ];
  // Los poco habituales solo aparecen si hay filas o están elegidos, para no ensuciar la barra.
  for (const k of ['pending_verification', 'expired'] as const) {
    if (countOf(k) > 0 || status.value === k) {
      list.push({ key: k, label: t(`self_registration.status.${k}`) as string, count: countOf(k), color: CHIP_COLORS[k] });
    }
  }
  list.push({ key: 'all', label: t('self_registration.queue.quick.all') as string, count: countOf('verified', 'approved', 'rejected', 'blocked_config'), color: CHIP_COLORS.all });
  return list;
});
function isChipActive(key: string): boolean {
  return key === 'all' ? status.value === '' : status.value === key;
}
function selectChip(key: string): void {
  status.value = key === 'all' ? '' : (key as StatusFilter);
}

// ---- Columnas y orden ----------------------------------------------------------------------------------------------
interface Column {
  key: string;
  label: string;
  sort?: SelfRegistrationSortKey;
  cls?: string;
}
const columns = computed<Column[]>(() => {
  const f = (k: string) => t(`self_registration.fields.${k}`) as string;
  const cols: Column[] = [
    { key: 'id', label: f('id'), sort: 'id' },
    { key: 'created_at', label: f('created_at'), sort: 'created_at' },
  ];
  if (isTmwe.value) cols.push({ key: 'titolare', label: f('titolare'), cls: 'sr-hide-md' });
  cols.push(
    { key: 'company', label: f('company_name'), sort: 'company_name' },
    { key: 'person', label: f('person') },
    { key: 'email', label: f('email'), sort: 'email' },
    { key: 'country', label: f('country'), sort: 'country_iso', cls: 'sr-hide-md' },
    { key: 'vat', label: f('vat_number'), cls: 'sr-hide-md' },
    { key: 'channel', label: `${f('channel')} · ${f('language')}`, cls: 'sr-hide-lg' },
    { key: 'customer', label: f('customer'), cls: 'sr-hide-md' },
    { key: 'reviewed', label: f('reviewed_by'), sort: 'reviewed_at', cls: 'sr-hide-lg' },
    { key: 'status', label: f('status'), sort: 'status' },
  );
  return cols;
});
function toggleSort(key: SelfRegistrationSortKey): void {
  if (sortKey.value === key) {
    if (sortDir.value === 'desc') sortDir.value = 'asc';
    else sortKey.value = null; // tercer clic: vuelve al orden por defecto (recibida, más nueva primero)
  } else {
    sortKey.value = key;
    sortDir.value = key === 'created_at' || key === 'id' || key === 'reviewed_at' ? 'desc' : 'asc';
  }
  if (page.value !== 1) page.value = 1;
  else void reload();
}
function sortIcon(col: Column): string {
  if (col.sort && sortKey.value === col.sort) return sortDir.value === 'asc' ? mdiArrowUp : mdiArrowDown;
  return mdiUnfoldMoreHorizontal;
}
function ariaSort(col: Column): 'ascending' | 'descending' | 'none' | undefined {
  if (!col.sort) return undefined;
  if (sortKey.value !== col.sort) return 'none';
  return sortDir.value === 'asc' ? 'ascending' : 'descending';
}

const hasFilters = computed(
  () =>
    status.value !== DEFAULT_STATUS ||
    !!dateFrom.value ||
    !!dateTo.value ||
    !!(search.value ?? '').trim() ||
    !!titolareId.value ||
    sortKey.value !== null,
);
function clearFilters(): void {
  status.value = DEFAULT_STATUS;
  dateFrom.value = null;
  dateTo.value = null;
  search.value = '';
  titolareId.value = null;
  sortKey.value = null;
  sortDir.value = 'desc';
}

/** Deja los filtros en la URL (replace, sin historial): al volver desde la ficha se conserva la vista. */
function syncUrl(): void {
  const q: Record<string, string> = {};
  if (status.value !== DEFAULT_STATUS) q.status = status.value;
  if (dateFrom.value) q.from = dateFrom.value;
  if (dateTo.value) q.to = dateTo.value;
  if ((search.value ?? '').trim()) q.q = (search.value ?? '').trim();
  if (titolareId.value) q.titolare = String(titolareId.value);
  if (sortKey.value) {
    q.sort = sortKey.value;
    q.dir = sortDir.value;
  }
  if (page.value > 1) q.page = String(page.value);
  void router.replace({ query: q });
}

function isOverdue(r: SelfRegistrationRow): boolean {
  if (r.status !== 'verified') return false;
  const h = hoursSince(r.verified_at);
  return h !== null && h >= REMINDER_HOURS;
}

let seq = 0;
async function reload(): Promise<void> {
  const mine = ++seq;
  loading.value = true;
  loadError.value = '';
  syncUrl();
  try {
    const res = await selfRegistrationService.list({
      status: status.value,
      sort: sortKey.value,
      dir: sortDir.value,
      date_from: dateFrom.value,
      date_to: dateTo.value,
      q: search.value,
      page: page.value,
      per_page: PER_PAGE,
      id_anagr_titolare: isTmwe.value ? titolareId.value : null,
    });
    if (mine !== seq) return;
    items.value = res.items;
    total.value = res.total;
    counts.value = res.counts;
  } catch (e) {
    if (mine !== seq) return;
    items.value = [];
    total.value = 0;
    counts.value = {};
    loadError.value = localizedErrorText(e, { t: (k) => t(k), te }, t('self_registration.errors.generic'));
  } finally {
    if (mine === seq) loading.value = false;
  }
}

function open(r: SelfRegistrationRow): void {
  void router.push({ name: 'settings-self-registration-detail', params: { id: String(r.id) } });
}

const searchLater = useDebouncedCallback(() => {
  page.value = 1;
  void reload();
}, 350);

watch([status, dateFrom, dateTo, titolareId], () => {
  selected.value = [];
  if (page.value !== 1) page.value = 1;
  else void reload();
});
watch(search, () => searchLater());
watch(page, () => {
  selected.value = [];
  void reload();
});
onMounted(reload);

// ---- Aprobación/rechazo por lotes (PLAN_AUTOREGISTRO.md §17, Fase 4) --------------------------------------------
// Solo las filas `verified` son decidibles; el resto no lleva checkbox. El api vuelve a comprobar el alcance y el
// estado fila a fila (omite con motivo lo que ya no aplique), esto solo evita intentos que seguro se omitirían.

const selected = ref<SelfRegistrationRow[]>([]);
const selectableItems = computed(() => items.value.filter((r) => r.status === 'verified'));

function isSelected(r: SelfRegistrationRow): boolean {
  return selected.value.some((s) => s.id === r.id);
}
function toggleRow(r: SelfRegistrationRow, checked: boolean | null): void {
  if (checked) {
    if (!isSelected(r)) selected.value = [...selected.value, r];
  } else {
    selected.value = selected.value.filter((s) => s.id !== r.id);
  }
}
const allSelectableChecked = computed(
  () => selectableItems.value.length > 0 && selectableItems.value.every((r) => isSelected(r)),
);
const someSelectableChecked = computed(() => selectableItems.value.some((r) => isSelected(r)));
function toggleSelectAll(): void {
  selected.value = allSelectableChecked.value ? [] : [...selectableItems.value];
}

const confirmStore = useConfirmStore();
const toastStore = useToastStore();
const bulkRun = useBulkRun<SelfRegistrationRow>({
  rows: () => items.value,
  selected,
  t: (key, params) => t(key, params ?? {}) as string,
  confirm: (o) => confirmStore.ask(o),
  toast: (kind, message) => toastStore.push(kind, message),
  describe: (r) => `#${r.id} · ${r.company_name || r.email}`.trim(),
  reasonLabel: (reason) => {
    const key = `self_registration.queue.bulk.skip_reason.${reason}`;
    return te(key) ? (t(key) as string) : reason;
  },
  afterApplied: async () => {
    selected.value = [];
    await reload();
  },
});

function runBulkApprove(): Promise<void> {
  return bulkRun.execute({
    label: t('self_registration.queue.bulk.approve') as string,
    run: (ids) => selfRegistrationService.bulkApprove(ids),
    successMessage: (n) => t('self_registration.queue.bulk.done', { n }) as string,
    skippedMessage: (done, skipped) => t('self_registration.queue.bulk.done_skipped', { done, skipped }) as string,
    failedMessage: t('self_registration.queue.bulk.failed') as string,
  });
}

const bulkRejectOpen = ref(false);
const bulkRejectNotes = ref('');
const bulkRejectMessage = ref('');

function openBulkReject(): void {
  bulkRejectNotes.value = '';
  bulkRejectMessage.value = '';
  bulkRejectOpen.value = true;
}

async function runBulkReject(): Promise<void> {
  if (!bulkRejectNotes.value.trim()) return;
  bulkRejectOpen.value = false;
  const notes = bulkRejectNotes.value.trim();
  const message = bulkRejectMessage.value.trim() || undefined;
  await bulkRun.execute({
    label: t('self_registration.queue.bulk.reject') as string,
    run: (ids) => selfRegistrationService.bulkReject(ids, notes, message),
    successMessage: (n) => t('self_registration.queue.bulk.done', { n }) as string,
    skippedMessage: (done, skipped) => t('self_registration.queue.bulk.done_skipped', { done, skipped }) as string,
    failedMessage: t('self_registration.queue.bulk.failed') as string,
    danger: true,
  });
}
</script>

<style scoped>
.sr-page {
  display: flex;
  flex-direction: column;
}
.sr-filters {
  display: flex;
  flex-wrap: wrap;
  gap: var(--cm-space-md, 16px);
  align-items: center;
  margin-bottom: var(--cm-space-md, 16px);
}
.sr-filter-narrow {
  max-width: 240px;
}
.sr-filter-date {
  max-width: 180px;
}
.sr-filter-search {
  min-width: 220px;
  max-width: 340px;
  flex: 1 1 auto;
}
.sr-filter-titolare {
  min-width: 260px;
}
.sr-row {
  cursor: pointer;
}
.sr-check-col {
  width: 1%;
  white-space: nowrap;
}
.sr-bulk-bar {
  display: flex;
  align-items: center;
  gap: var(--cm-space-sm, 8px);
  padding: 8px 12px;
  margin-bottom: var(--cm-space-sm, 8px);
  border-radius: 4px;
  background: var(--cm-surface-variant, rgba(0, 0, 0, 0.04));
}
.sr-pager {
  display: flex;
  align-items: center;
  padding: 8px 16px;
}
.sr-muted {
  color: var(--cm-text-muted);
  font-size: var(--cm-fs-xs, 12px);
}
.sr-mono {
  font-family: var(--cm-font-mono, monospace);
}
.sr-nowrap {
  white-space: nowrap;
}
.sr-chips {
  display: flex;
  flex-wrap: wrap;
  gap: var(--cm-space-sm, 8px);
  margin-bottom: var(--cm-space-md, 16px);
}
.sr-chip-count {
  margin-left: 6px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.sr-sort {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  background: none;
  border: 0;
  padding: 0;
  font: inherit;
  color: inherit;
  cursor: pointer;
  white-space: nowrap;
}
.sr-sort:focus-visible {
  outline: 2px solid currentColor;
  outline-offset: 2px;
}
.sr-email {
  overflow-wrap: anywhere;
}
.sr-status-cell {
  min-width: 150px;
}
.sr-blocked {
  margin-top: 4px;
  max-width: 320px;
  font-size: var(--cm-fs-xs, 12px);
  line-height: 1.35;
  white-space: normal;
}
/* Pantallas medianas y pequeñas: se ocultan las columnas secundarias (los datos siguen en la ficha). */
@media (max-width: 1400px) {
  .sr-hide-lg {
    display: none;
  }
}
@media (max-width: 1100px) {
  .sr-hide-md {
    display: none;
  }
}
@media (max-width: 700px) {
  .sr-filter-narrow,
  .sr-filter-date,
  .sr-filter-search,
  .sr-filter-titolare {
    max-width: none;
    min-width: 0;
    flex: 1 1 100%;
  }
}
</style>
