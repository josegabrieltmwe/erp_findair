<template>
  <div class="cockpit" data-testid="cockpit-page">
    <header class="cockpit__head">
      <h1 class="cockpit__title">{{ t("cockpit.title") }}</h1>
      <nav class="cockpit__areas" :aria-label="t('cockpit.title')">
        <button
          v-for="a in areas"
          :key="a.id"
          type="button"
          class="cockpit__area"
          :class="{ 'cockpit__area--on': a.id === area }"
          :aria-pressed="a.id === area"
          :data-testid="`cockpit-area-${a.id}`"
          @click="setArea(a.id)"
        >
          {{ t(`cockpit.area.${a.id}`) }}<span class="cockpit__n">{{ show(a.total) }}</span>
        </button>
      </nav>
      <v-spacer />
      <v-btn variant="tonal" size="small" prepend-icon="mdi-refresh" :loading="loading" data-testid="cockpit-refresh" @click="load(true)">
        {{ t("home.landing.refresh") }}
      </v-btn>
    </header>

    <div class="cockpit__groups">
      <div v-for="g in groups" :key="g.id" class="cockpit__group">
        <span class="cockpit__group-name">{{ t(`cockpit.group.${g.id}`) }}</span>
        <v-chip
          v-for="q in g.queues"
          :key="q.key"
          :variant="current?.key === q.key ? 'flat' : 'outlined'"
          :color="current?.key === q.key ? 'primary' : undefined"
          :data-testid="`cockpit-queue-${q.key}`"
          @click="open(q.key)"
        >
          {{ t(`cockpit.queue.${q.key}`) }}
          <span v-if="q.counter" class="cockpit__n">{{ show(counts[q.key]) }}</span>
        </v-chip>
      </div>
    </div>

    <div class="cockpit__work" :class="{ 'cockpit__work--panel': panelId !== null }">
    <section v-if="current" class="cockpit__queue">
      <header class="cockpit__queue-head">
        <h2 class="text-subtitle-1 font-weight-medium">{{ t(`cockpit.queue.${current.key}`) }}</h2>
        <v-spacer />
        <v-btn size="small" variant="text" prepend-icon="mdi-open-in-new" data-testid="cockpit-full" @click="openFull">
          {{ t("home.queue.open_full") }}
        </v-btn>
        <v-btn icon="mdi-close" size="small" variant="text" :aria-label="t('home.queue.close')" data-testid="cockpit-close" @click="open(null)" />
      </header>
      <p v-if="current.kind === 'link'" class="text-body-2">{{ t("cockpit.only_screen") }}</p>
      <component
        :is="QUEUE_BODIES[current.kind]"
        v-else
        :key="current.key"
        ref="body"
        :tile="current.tile"
        v-bind="bodyProps"
        @open="(id: number) => (panelId = id)"
        @changed="load()"
      />
    </section>
    <p v-else class="text-medium-emphasis" data-testid="cockpit-empty">{{ t("cockpit.pick") }}</p>
    <CockpitPanel v-if="panelKind && panelId !== null" :key="panelKind" :kind="panelKind" :id="panelId" @close="panelId = null" @changed="onRecordChanged" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useDisplay } from "vuetify";
import { useRoute, useRouter } from "vue-router";
import { useI18n } from "vue-i18n";
import { QUEUE_BODIES } from "@/modules/home/queue/queue_bodies";
import { tileQuery } from "@/modules/home/queue/queue_catalog";
import {
  areaGroups,
  cockpitQueue,
  COCKPIT_AREAS,
  COCKPIT_QUEUES,
  sumCounts,
  type CockpitAreaId,
} from "../catalog";
import { useCockpitCounts } from "../useCockpitCounts";
import CockpitPanel from "../CockpitPanel.vue";

const { t, locale } = useI18n();
const route = useRoute();
const router = useRouter();
const { counts, loading, load } = useCockpitCounts();

// Área y cola abierta viven en la dirección, para volver o compartirla.
const current = computed(() => cockpitQueue(route.query.cola));
const area = computed<CockpitAreaId>(
  () => COCKPIT_AREAS.find((a) => a === route.query.area) ?? current.value?.area ?? "pickup",
);

const areas = computed(() =>
  COCKPIT_AREAS.map((id) => ({ id, total: sumCounts(COCKPIT_QUEUES.filter((q) => q.area === id), counts.value) })),
);
const groups = computed(() =>
  areaGroups(area.value).map((id) => ({ id, queues: COCKPIT_QUEUES.filter((q) => q.area === area.value && q.group === id) })),
);

const show = (n: number | null | undefined) =>
  typeof n === "number" ? new Intl.NumberFormat(locale.value).format(n) : t("cockpit.na");

// Ficha al lado de la cola solo en pantallas anchas; en las demás, la ventana de siempre.
const { width } = useDisplay();
const panelId = ref<number | null>(null);
const panelKind = computed(() => {
  const kind = current.value?.kind;
  return width.value >= 1100 && (kind === "shipment" || kind === "cargo") ? kind : null;
});
const bodyProps = computed(() => ({
  ...current.value?.bodyProps,
  ...(panelKind.value ? { panel: true, openId: panelId.value } : {}),
}));
watch(
  () => current.value?.key,
  () => (panelId.value = null),
);

const body = ref<{ refresh?: () => Promise<void> } | null>(null);
function onRecordChanged(): void {
  void body.value?.refresh?.();
  void load();
}

/** Cambiar de área cierra la cola: no debe parecer que pertenece a la nueva. */
function setArea(id: CockpitAreaId): void {
  void router.replace({ query: { area: id } });
}

function open(key: string | null): void {
  void router.replace({ query: key ? { area: area.value, cola: key } : { area: area.value } });
}

function openFull(): void {
  const tile = current.value!.tile;
  void router.push({ name: tile.link.page, query: tileQuery(tile) });
}
</script>

<style scoped lang="scss">
.cockpit { display: flex; flex-direction: column; gap: 14px; width: 100%; padding: 20px 20px 64px; }
.cockpit__head { display: flex; align-items: center; gap: 16px; flex-wrap: wrap; border-bottom: 1px solid rgba(var(--v-border-color), var(--v-border-opacity)); padding-bottom: 8px; }
.cockpit__title { font-size: 1.4rem; font-weight: 700; margin: 0; }
.cockpit__areas { display: flex; flex-wrap: wrap; gap: 4px; }
.cockpit__area { border: 0; background: none; color: inherit; font: inherit; font-size: 0.875rem; padding: 6px 10px; border-radius: 6px; cursor: pointer; opacity: 0.75; }
.cockpit__area--on { background: rgba(var(--v-theme-primary), 0.12); color: rgb(var(--v-theme-primary)); font-weight: 600; opacity: 1; }
.cockpit__n { margin-left: 6px; font-weight: 600; font-variant-numeric: tabular-nums; }
.cockpit__groups { display: flex; flex-wrap: wrap; gap: 8px 24px; }
.cockpit__group { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.cockpit__group-name { font-size: 0.8rem; opacity: 0.65; }
.cockpit__work { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; align-items: start; }
.cockpit__work--panel { grid-template-columns: minmax(0, 1fr) 480px; }
.cockpit__queue { min-width: 0; display: flex; flex-direction: column; gap: 8px; min-height: 0; }
.cockpit__queue-head { display: flex; align-items: center; gap: 8px; }
</style>
