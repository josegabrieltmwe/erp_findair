<template>
  <!--
    Selector de moneda de VISUALIZACIÓN para el menú del usuario: solo cambia cómo se pintan los importes de las
    pantallas que lo piden (cotizaciones, tarifas…). No se guarda en el servidor ni afecta a facturas, cobros ni a
    nada que se envíe al API. La primera opción es «moneda original» (cada importe en la suya).
    Banderas: emoji de indicador regional, igual que LanguageSwitcher (sin recursos gráficos).
  -->
  <div class="csw" :class="{ 'csw--open': open }" data-testid="currency-switcher">
    <div class="csw-line">
      <button
        type="button"
        class="csw-trigger"
        data-testid="currency-trigger"
        :title="t('platform.currency.switch')"
        :aria-label="t('platform.currency.switch')"
        aria-haspopup="listbox"
        :aria-expanded="open"
        @click="toggle"
      >
        <span class="csw-flag">{{ active ? flagOf(active) : '🌐' }}</span>
        <span class="csw-name">{{ active ?? t('platform.currency.original') }}</span>
        <v-icon icon="mdi-chevron-down" size="13" class="csw-caret" />
      </button>
      <span v-if="active && rateInfo" ref="infoWrap" class="csw-info-wrap" @keydown.esc.stop="infoOpen = false">
        <button
          type="button"
          class="csw-info"
          data-testid="currency-info"
          :aria-label="t('platform.currency.info')"
          :aria-expanded="infoOpen"
          :aria-controls="infoId"
          @click="infoOpen = !infoOpen"
        >
          <v-icon icon="mdi-information-outline" size="18" />
        </button>
        <span v-if="infoOpen" :id="infoId" role="tooltip" class="csw-tip" data-testid="currency-note">
          {{ t('platform.currency.note', { rate: rateText, code: active, date: dateText }) }}
        </span>
      </span>
    </div>

    <ul v-if="open" class="csw-menu" role="listbox" :aria-label="t('platform.currency.switch')" @mousedown.prevent>
      <li
        role="option"
        :aria-selected="!active"
        class="csw-item"
        :class="{ 'csw-item--active': !active }"
        data-testid="currency-option"
        data-currency=""
        @click="select('')"
      >
        <span class="csw-flag">🌐</span>
        <span class="csw-name">{{ t('platform.currency.original') }}</span>
        <v-icon v-if="!active" icon="mdi-check" size="15" class="csw-check" />
      </li>
      <li
        v-for="o in options"
        :key="o.code"
        role="option"
        :aria-selected="o.code === active"
        class="csw-item"
        :class="{ 'csw-item--active': o.code === active }"
        data-testid="currency-option"
        :data-currency="o.code"
        @click="select(o.code)"
      >
        <span class="csw-flag">{{ flagOf(o.code) }}</span>
        <span class="csw-name"><b>{{ o.code }}</b> <span class="csw-sub">{{ o.name }}</span></span>
        <v-icon v-if="o.code === active" icon="mdi-check" size="15" class="csw-check" />
      </li>
    </ul>
    <p v-if="failed" class="csw-error" role="alert">{{ t('platform.currency.error') }}</p>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useDisplayCurrency } from '../utils/displayCurrency';

const { t, locale } = useI18n({ useScope: 'global' });
const { active, options, rateInfo, choose, preload } = useDisplayCurrency();

const open = ref(false);
const infoOpen = ref(false);
const failed = ref(false);
const infoId = useId();
const infoWrap = ref<HTMLElement | null>(null);

/** Moneda → país de su bandera: las dos primeras letras salvo estas excepciones. */
const FLAG_EXCEPTIONS: Record<string, string> = {
  EUR: 'EU', XAF: 'CM', XOF: 'SN', XCD: 'AG', XPF: 'PF', ANG: 'SX', BAM: 'BA',
};
function flagOf(code: string): string {
  const cc = (FLAG_EXCEPTIONS[code] ?? code.slice(0, 2)).toUpperCase();
  if (!/^[A-Z]{2}$/.test(cc)) return '🏳️';
  const base = 0x1f1e6;
  const A = 'A'.charCodeAt(0);
  return String.fromCodePoint(base + (cc.charCodeAt(0) - A), base + (cc.charCodeAt(1) - A));
}

const rateText = computed(() =>
  rateInfo.value ? new Intl.NumberFormat(String(locale.value), { minimumFractionDigits: 4, maximumFractionDigits: 4 }).format(rateInfo.value.rate) : '',
);
const dateText = computed(() => {
  const d = rateInfo.value?.date;
  if (!d) return '';
  const date = new Date(`${d.slice(0, 10)}T00:00:00`);
  return Number.isNaN(date.getTime()) ? d : date.toLocaleDateString(String(locale.value), { year: 'numeric', month: 'short', day: 'numeric' });
});

async function toggle(): Promise<void> {
  open.value = !open.value;
  infoOpen.value = false;
  failed.value = false;
  if (open.value) await preload(); // las monedas elegibles salen del snapshot
}

async function select(code: string): Promise<void> {
  failed.value = false;
  infoOpen.value = false;
  if (!(await choose(code || null))) {
    failed.value = true;
    return;
  }
  open.value = false;
}

function onPointer(ev: Event): void {
  if (infoOpen.value && !infoWrap.value?.contains(ev.target as Node)) infoOpen.value = false;
}
watch(infoOpen, (v) => {
  if (v) document.addEventListener('pointerdown', onPointer, true);
  else document.removeEventListener('pointerdown', onPointer, true);
});
function onKey(ev: KeyboardEvent): void {
  if (ev.key === 'Escape' && open.value) open.value = false;
}
onMounted(() => window.addEventListener('keydown', onKey));
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey);
  document.removeEventListener('pointerdown', onPointer, true);
});
</script>

<style scoped lang="scss">
.csw {
  position: relative;
}
.csw-line {
  display: flex;
  align-items: center;
}
.csw-trigger {
  display: flex;
  flex: 1;
  align-items: center;
  gap: 8px;
  padding: 8px 14px;
  font: inherit;
  font-size: 13px;
  color: rgb(var(--v-theme-on-surface));
  background: transparent;
  border: 0;
  border-radius: 6px;
  cursor: pointer;
  text-align: left;
}
.csw-trigger:hover {
  background: rgb(var(--v-theme-surface-variant));
}
.csw-flag {
  font-size: 15px;
  line-height: 1;
}
.csw-name {
  flex: 1;
}
.csw-sub {
  font-size: 11.5px;
  color: rgb(var(--v-theme-on-surface-variant));
}
.csw-caret {
  opacity: 0.6;
}
.csw-info-wrap {
  position: relative;
  flex: none;
}
.csw-info {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  margin-right: 6px;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: rgb(var(--v-theme-on-surface-variant));
  cursor: pointer;
}
.csw-info:hover,
.csw-info[aria-expanded='true'] {
  background: rgb(var(--v-theme-surface-variant));
}
.csw-tip {
  position: absolute;
  inset-block-end: calc(100% + 4px);
  inset-inline-end: 0;
  z-index: 230;
  box-sizing: border-box;
  width: 14rem;
  padding: 10px 12px;
  border: 1px solid rgba(var(--v-border-color, 0, 0, 0), 0.14);
  border-radius: 8px;
  background: rgb(var(--v-theme-surface));
  box-shadow: 0 6px 18px -4px rgba(0, 0, 0, 0.2);
  font-size: 12px;
  line-height: 1.4;
}
.csw-menu {
  margin: 0;
  padding: 0 0 0 16px;
  list-style: none;
  max-height: 260px;
  overflow-y: auto;
}
.csw-item {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 7px 10px;
  border-radius: 7px;
  cursor: pointer;
  font-size: 13px;
  color: rgb(var(--v-theme-on-surface));
}
.csw-item:hover {
  background: rgb(var(--v-theme-surface-variant));
}
.csw-item--active {
  font-weight: 600;
  color: rgb(var(--v-theme-primary));
}
.csw-check {
  color: rgb(var(--v-theme-primary));
}
.csw-error {
  margin: 4px 14px 6px;
  font-size: 12px;
  color: rgb(var(--v-theme-error));
}
</style>
