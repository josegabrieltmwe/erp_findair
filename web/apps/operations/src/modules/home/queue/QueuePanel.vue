<template>
  <section ref="root" class="queue-panel" :data-testid="`home-queue-${tile.key}`">
    <header class="queue-panel__head">
      <h2 class="text-subtitle-1 font-weight-medium">
        {{ t(`home.today.tile.${tile.key}.label`) }}
      </h2>
      <v-spacer />
      <v-btn size="small" variant="text" prepend-icon="mdi-open-in-new" data-testid="home-queue-full" @click="openFull">
        {{ t("home.queue.open_full") }}
      </v-btn>
      <v-btn icon="mdi-close" size="small" variant="text" :aria-label="t('home.queue.close')" data-testid="home-queue-close" @click="emit('close')" />
    </header>
    <component :is="body" :key="tile.key" :tile="tile" @changed="emit('changed')" />
  </section>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent, onMounted, ref, watch } from "vue";
import { useRouter } from "vue-router";
import { useI18n } from "vue-i18n";
import type { TodayTile } from "@shared/dashboard/today_catalog";
import { HOME_QUEUES, tileQuery } from "./queue_catalog";

const props = defineProps<{ tile: TodayTile }>();
const emit = defineEmits<{ close: []; changed: [] }>();
const { t } = useI18n();
const router = useRouter();

const BODIES = {
  shipment: defineAsyncComponent(() => import("./ShipmentQueue.vue")),
  pickup: defineAsyncComponent(() => import("./PickupQueue.vue")),
  giacenze: defineAsyncComponent(() => import("./GiacenzeQueue.vue")),
  cargo: defineAsyncComponent(() => import("./CargoQueue.vue")),
  crm: defineAsyncComponent(() => import("./CrmQueue.vue")),
  payments: defineAsyncComponent(() => import("./PaymentsQueue.vue")),
};
const body = computed(() => BODIES[HOME_QUEUES[props.tile.key].kind]);

function openFull(): void {
  void router.push({ name: props.tile.link.page, query: tileQuery(props.tile) });
}

const root = ref<HTMLElement | null>(null);
const show = () => root.value?.scrollIntoView?.({ behavior: "smooth", block: "nearest" });
onMounted(show);
watch(() => props.tile.key, show, { flush: "post" });
</script>

<style scoped lang="scss">
.queue-panel {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-height: 0;
}
.queue-panel__head {
  display: flex;
  align-items: center;
  gap: 8px;
}
</style>
