<template>
  <!-- Inicio → «Hoy»: solo lo que espera una acción. Los volúmenes están en «Indicadores». -->
  <div class="home-page" data-testid="home-today-page">
    <HomeHeader active="today" :status="board?.statusText" @refresh="board?.reload()" />
    <TodayBoard ref="board" />
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import TodayBoard from '@shared/dashboard/TodayBoard.vue';
import HomeHeader from '@/modules/home/components/HomeHeader.vue';

const board = ref<InstanceType<typeof TodayBoard> | null>(null);
</script>

<style scoped lang="scss">
.home-page { display: flex; flex-direction: column; gap: 16px; width: 100%; max-width: 1180px; margin: 0 auto; padding: 24px 20px 64px; }
</style>
