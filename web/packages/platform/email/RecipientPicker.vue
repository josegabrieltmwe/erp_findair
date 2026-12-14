<template>
  <div class="rp">
    <div class="rp__label">{{ label }}</div>

    <!-- Audiencia elegible del escenario (contactos/partners). -->
    <v-autocomplete
      :model-value="null"
      :items="availableItems"
      :loading="loading || searching"
      :no-filter="!!search"
      item-title="label"
      item-value="key"
      :filter-keys="['title', 'raw.sub']"
      @update:search="onSearch"
      :placeholder="t('platform.email.pick_recipient')"
      :no-data-text="t('platform.email.no_recipients')"
      prepend-inner-icon="mdi-account-multiple-outline"
      variant="outlined"
      density="comfortable"
      hide-details
      hide-selected
      @update:model-value="onPickCatalog"
    >
      <template #item="{ props: itemProps, item }">
        <v-list-item v-bind="itemProps">
          <v-list-item-subtitle
            v-if="item.raw.sub !== null"
            :class="{ 'rp__no-address': !item.raw.sub }"
          >
            {{ item.raw.sub || t('platform.email.no_address') }}
          </v-list-item-subtitle>
          <template v-if="item.raw.badge" #append>
            <v-chip size="x-small" variant="tonal" color="primary">{{ item.raw.badge }}</v-chip>
          </template>
        </v-list-item>
      </template>
    </v-autocomplete>

    <!-- Añadir email manual. -->
    <div v-if="allowManual" class="rp__manual">
      <v-text-field
        v-model="manualInput"
        :placeholder="t('platform.email.add_manual')"
        prepend-inner-icon="mdi-email-plus-outline"
        variant="outlined"
        density="comfortable"
        hide-details
        :error="manualInput !== '' && !isValidEmail(manualInput)"
        @keydown.enter.prevent="addManual"
      >
        <template #append-inner>
          <v-btn
            :disabled="!isValidEmail(manualInput)"
            size="small"
            variant="text"
            icon="mdi-plus"
            @click="addManual"
          />
        </template>
      </v-text-field>
    </div>

    <!-- Seleccionados (chips). -->
    <div v-if="modelValue.length" class="rp__chips">
      <v-chip
        v-for="r in modelValue"
        :key="chipKey(r)"
        size="small"
        :color="r.source === 'manual' ? 'secondary' : 'primary'"
        variant="tonal"
        closable
        @click:close="remove(r)"
      >
        <v-icon
          :icon="r.source === 'manual' ? 'mdi-email-outline' : 'mdi-account'"
          size="13"
          start
        />
        {{ chipLabel(r) }}
      </v-chip>
    </div>
    <div v-else class="rp__hint">{{ hint || t('platform.email.recipients_hint') }}</div>

    <!-- Destinatarios con varias direcciones: cuáles reciben el correo. -->
    <div v-for="r in withAddresses" :key="chipKey(r)" class="rp__addresses" data-testid="recipient-addresses">
      <div class="rp__addresses-name">{{ r.name }}</div>
      <v-checkbox
        v-for="email in r.addresses"
        :key="email"
        :model-value="r.selectedAddresses?.includes(email) ?? false"
        :label="email"
        density="compact"
        hide-details
        @update:model-value="toggleAddress(r, email, !!$event)"
      />
      <div v-if="!r.addresses?.length" class="rp__no-address">
        {{ t('platform.email.no_address_hint') }}
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import type { Recipient } from './types';

const props = withDefaults(
  defineProps<{
    /** Destinatarios seleccionados (v-model). */
    modelValue: Recipient[];
    /** Audiencia elegible ya cargada por el consumidor. */
    audience: Recipient[];
    loading?: boolean;
    allowManual?: boolean;
    /** Búsqueda remota (opcional): sustituye al filtrado local de `audience`. */
    search?: (term: string) => Promise<Recipient[]>;
    label: string;
    hint?: string;
  }>(),
  { loading: false, allowManual: true },
);

const emit = defineEmits<{ 'update:modelValue': [Recipient[]] }>();

const { t } = useI18n();
const manualInput = ref('');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
function isValidEmail(v: string): boolean {
  return EMAIL_RE.test(v.trim());
}

/** Clave estable de un recipient (id de catálogo o email en minúsculas). */
function keyOf(r: Recipient): string {
  return r.id != null ? `id:${r.id}` : `em:${(r.email ?? '').toLowerCase()}`;
}
function chipKey(r: Recipient): string {
  return keyOf(r);
}
function chipLabel(r: Recipient): string {
  if (r.name && r.email) return `${r.name} <${r.email}>`;
  return r.name || r.email || String(r.id ?? '');
}

const withAddresses = computed(() => props.modelValue.filter((r) => r.addresses));

function toggleAddress(r: Recipient, email: string, on: boolean): void {
  const current = r.selectedAddresses ?? [];
  const next = on ? [...current, email] : current.filter((x) => x !== email);
  emit(
    'update:modelValue',
    props.modelValue.map((x) => (keyOf(x) === keyOf(r) ? { ...x, selectedAddresses: next } : x)),
  );
}

const selectedKeys = computed(() => new Set(props.modelValue.map(keyOf)));

// Búsqueda remota: resultados de la última consulta (null = sin consulta, se usa `audience`).
const remote = ref<Recipient[] | null>(null);
const searching = ref(false);
let searchTimer: ReturnType<typeof setTimeout> | null = null;
let searchSeq = 0;

function onSearch(term: string | null): void {
  if (!props.search) return;
  if (searchTimer) clearTimeout(searchTimer);
  const q = (term ?? '').trim();
  if (q.length < 2) {
    remote.value = null;
    searching.value = false;
    return;
  }
  searching.value = true;
  searchTimer = setTimeout(async () => {
    const seq = ++searchSeq;
    try {
      const found = await props.search!(q);
      if (seq === searchSeq) remote.value = found;
    } catch {
      if (seq === searchSeq) remote.value = [];
    } finally {
      if (seq === searchSeq) searching.value = false;
    }
  }, 250);
}

onBeforeUnmount(() => {
  if (searchTimer) clearTimeout(searchTimer);
});

/** Items del autocomplete = audiencia (o resultado de la búsqueda remota) menos lo ya seleccionado. */
const availableItems = computed(() =>
  (remote.value ?? props.audience)
    .filter((r) => !selectedKeys.value.has(keyOf(r)))
    .map((r) => ({
      key: keyOf(r),
      label: r.name && r.email ? `${r.name} — ${r.email}` : r.name || r.email || String(r.id),
      badge: r.badge ?? '',
      sub: r.addresses ? r.addresses.join(', ') : null,
      recipient: r,
    })),
);

function onPickCatalog(key: string | null): void {
  if (key == null) return;
  const item = availableItems.value.find((i) => i.key === key);
  if (!item) return;
  // De entrada van las direcciones que saldrían sin elegir nada; el operador puede cambiarlas.
  add({ ...item.recipient, selectedAddresses: [...(item.recipient.selectedAddresses ?? [])] });
}

function addManual(): void {
  const email = manualInput.value.trim().toLowerCase();
  if (!isValidEmail(email)) return;
  if (selectedKeys.value.has(`em:${email}`)) {
    manualInput.value = '';
    return;
  }
  add({ email, source: 'manual' });
  manualInput.value = '';
}

function add(r: Recipient): void {
  if (selectedKeys.value.has(keyOf(r))) return;
  emit('update:modelValue', [...props.modelValue, r]);
}

function remove(r: Recipient): void {
  const k = keyOf(r);
  emit(
    'update:modelValue',
    props.modelValue.filter((x) => keyOf(x) !== k),
  );
}
</script>

<style scoped lang="scss">
.rp {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.rp__label {
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: rgb(var(--v-theme-on-surface-variant));
}
.rp__chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.rp__addresses {
  border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  border-radius: 8px;
  padding: 6px 10px;
}
.rp__addresses-name {
  font-size: 12.5px;
  font-weight: 700;
}
.rp__no-address {
  font-size: 12px;
  color: rgb(var(--v-theme-warning));
  opacity: 1;
}
.rp__hint {
  font-size: 12px;
  color: rgb(var(--v-theme-on-surface-variant));
  opacity: 0.7;
}
</style>
