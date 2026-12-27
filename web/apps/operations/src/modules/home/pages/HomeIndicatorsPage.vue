<template>
  <!-- Inicio → «Indicadores»: el cuadro de mando completo (volúmenes y resúmenes). -->
  <div class="home-indicators" data-testid="home-indicators">
    <HomeHeader active="indicators" :status="updatedText" @refresh="dashboard?.reload()" />
    <HomePage ref="dashboard" :categories="categories" :hide-zero="true" />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import HomePage from '@shared/dashboard/HomePage.vue';
import HomeHeader from '@/modules/home/components/HomeHeader.vue';
import type { KpiCategory } from '@shared/dashboard/home_kpi_catalog';

const { t, locale } = useI18n();
const dashboard = ref<InstanceType<typeof HomePage> | null>(null);

const categories: KpiCategory[] = [
  'cargo_lifecycle',
  'cargo_in_transit',
  'courier_ops_in',
  'courier_ops_out',
  'assist',
  'warehouse',
  'commercial_leads',
  'tracking_indicators',
];

const updatedText = computed(() => {
  const ts = dashboard.value?.updatedAt;
  if (!ts) return '';
  const time = new Date(ts).toLocaleTimeString(String(locale.value), { hour: '2-digit', minute: '2-digit' });
  return t('home.landing.updated_at', { time });
});
</script>

<style scoped lang="scss">
.home-indicators { display: flex; flex-direction: column; gap: 12px; width: 100%; max-width: 1180px; margin: 0 auto; padding: 24px 20px 64px; }
</style>
