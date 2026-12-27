<template>
  <!-- `row`: línea con interruptor para el menú del usuario; sin ella, botón de icono. -->
  <button
    v-if="row"
    type="button"
    role="switch"
    class="platform-theme-row"
    :aria-checked="isDark"
    data-testid="theme-row"
    @click="toggle"
  >
    <v-icon icon="mdi-weather-night" size="16" />
    <span class="platform-theme-row__label">{{ t('platform.topbar.dark_theme') }}</span>
    <v-icon :icon="isDark ? 'mdi-toggle-switch' : 'mdi-toggle-switch-off-outline'" size="24" :color="isDark ? 'primary' : undefined" />
  </button>
  <button
    v-else
    type="button"
    class="platform-theme-toggle"
    :title="isDark ? t('platform.topbar.light_theme') : t('platform.topbar.dark_theme')"
    @click="toggle"
  >
    <v-icon :icon="isDark ? 'mdi-weather-sunny' : 'mdi-weather-night'" size="18" />
  </button>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useTheme } from 'vuetify';
import { applyThemeMode, themeMode, toggleThemeMode } from './themeMode';

defineProps<{ row?: boolean }>();
const { t } = useI18n();
const theme = useTheme();
const isDark = computed(() => themeMode.value === 'dark');

// Única vía para cambiar el tema: guarda la preferencia (themeMode.ts) y la aplica a la paleta de la pantalla
// actual. Las demás pantallas la leen al montarse, así que cambiar de página no cambia el tema.
function toggle(): void {
  toggleThemeMode();
  applyThemeMode(theme);
}
</script>

<style scoped>
.platform-theme-row {
  display: flex;
  width: 100%;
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
.platform-theme-row:hover,
.platform-theme-row:focus-visible {
  background: rgb(var(--v-theme-surface-variant));
}
.platform-theme-row__label {
  flex: 1;
}

.platform-theme-toggle {
  display: inline-grid;
  width: 34px;
  height: 34px;
  padding: 0;
  place-items: center;
  color: rgb(var(--v-theme-on-surface));
  background: transparent;
  border: 0;
  border-radius: 50%;
  cursor: pointer;
  opacity: var(--v-medium-emphasis-opacity);
}

.platform-theme-toggle:hover,
.platform-theme-toggle:focus-visible {
  background: rgba(var(--v-theme-on-surface), 0.08);
  opacity: 1;
}
</style>
