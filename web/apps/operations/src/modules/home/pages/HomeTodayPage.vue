<template>
  <!-- Inicio → «Hoy»: solo lo que espera una acción. Los volúmenes están en «Indicadores». -->
  <div class="home-page" data-testid="home-today-page">
    <HomeHeader active="today" :status="board?.statusText" @refresh="board?.reload()" />
    <TodayBoard ref="board" :queue-keys="queueKeys" @queue="openQueue" @group="onGroup" />
    <QueuePanel v-if="tile" :tile="tile" @close="openQueue(null)" @changed="board?.refreshTile(tile.key)" />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import TodayBoard from '@shared/dashboard/TodayBoard.vue';
import HomeHeader from '@/modules/home/components/HomeHeader.vue';
import QueuePanel from '@/modules/home/queue/QueuePanel.vue';
import { HOME_QUEUES, homeQueuesEnabled, queueTile } from '@/modules/home/queue/queue_catalog';

const board = ref<InstanceType<typeof TodayBoard> | null>(null);

// La cola abierta vive en la dirección (`?cola=`), para volver o compartirla.
const route = useRoute();
const router = useRouter();
const enabled = homeQueuesEnabled();
const queueKeys = enabled ? Object.keys(HOME_QUEUES) : [];
const tile = computed(() => (enabled ? queueTile(route.query.cola) : undefined));

/** Cambiar de grupo cierra una cola que no sea de ese grupo. */
function onGroup(group: string | null): void {
  if (group && tile.value && tile.value.group !== group) openQueue(null);
}

function openQueue(key: string | null): void {
  const query = { ...route.query };
  if (key) query.cola = key;
  else delete query.cola;
  void router.replace({ query, hash: route.hash });
}
</script>

<style scoped lang="scss">
.home-page { display: flex; flex-direction: column; gap: 16px; width: 100%; max-width: 1180px; margin: 0 auto; padding: 24px 20px 64px; }
</style>
