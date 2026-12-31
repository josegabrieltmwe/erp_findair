<template>
  <!-- Cabecera común de Inicio: «Hoy» y las secciones de indicadores, con un solo «Actualizar». -->
  <header class="home-header">
    <h1 class="home-header__title">{{ t('home.header.title') }}</h1>
    <nav class="home-header__tabs" :aria-label="t('home.header.title')">
      <router-link :to="{ name: 'home' }" :class="tabClass('today')" :aria-current="active === 'today' ? 'page' : undefined" data-testid="home-tab-today">
        {{ t('home.header.today') }}
      </router-link>
      <router-link
        v-for="section in HOME_TAB_SECTIONS"
        :key="section.id"
        :to="{ name: 'home-indicators', hash: `#${section.id}` }"
        :class="tabClass(section.id)"
        :aria-current="active === section.id ? 'page' : undefined"
        :data-testid="`home-tab-${section.id}`"
      >
        {{ kpiSectionTitle(t, section) }}
      </router-link>
    </nav>
    <router-link v-if="cockpit" :to="{ name: 'cockpit' }" class="home-header__tab" data-testid="home-tab-cockpit">{{ t('cockpit.title') }}</router-link>
    <v-spacer />
    <span v-if="status" class="home-header__status" data-testid="home-updated">{{ status }}</span>
    <v-btn variant="tonal" size="small" prepend-icon="mdi-refresh" data-testid="home-refresh" @click="$emit('refresh')">
      {{ t('home.landing.refresh') }}
    </v-btn>
  </header>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { kpiSectionTitle, type HomeSectionId } from '@shared/dashboard/home_kpi_catalog';
import { HOME_TAB_SECTIONS } from '@/modules/home/sections';
import { cockpitEnabled } from '@/modules/cockpit/catalog';

type Tab = 'today' | HomeSectionId;
const props = defineProps<{ active: Tab; status?: string }>();
defineEmits<{ (e: 'refresh'): void }>();
const { t } = useI18n();
const cockpit = cockpitEnabled();

function tabClass(tab: Tab): string[] {
  return ['home-header__tab', props.active === tab ? 'home-header__tab--on' : ''];
}
</script>

<style scoped lang="scss">
.home-header { display: flex; align-items: center; gap: 20px; flex-wrap: wrap; border-bottom: 1px solid rgba(var(--v-border-color), var(--v-border-opacity)); }
.home-header__title { font-size: 1.4rem; font-weight: 700; margin: 0; padding-bottom: 8px; }
.home-header__tabs { display: flex; flex-wrap: wrap; column-gap: 16px; align-self: flex-end; }
.home-header__tab { padding: 10px 4px; border-bottom: 3px solid transparent; text-decoration: none; color: inherit; opacity: 0.7; font-size: 0.875rem; }
.home-header__tab--on { border-bottom-color: rgb(var(--v-theme-primary)); color: rgb(var(--v-theme-primary)); font-weight: 700; opacity: 1; }
.home-header__status { font-size: 0.8rem; opacity: 0.7; }
</style>
