<template>
  <span
    v-if="from || to"
    class="frs"
    :title="`${from || '—'} → ${to || '—'}`"
    data-testid="ficha-route-strip"
  >
    <span class="frs-end">{{ from || "—" }}</span>
    <span class="frs-track" aria-hidden="true">
      <i class="frs-fill" :style="{ width: `${pct}%` }" />
    </span>
    <span class="frs-end">{{ to || "—" }}</span>
  </span>
</template>

<script setup lang="ts">
import { computed } from "vue";

/**
 * Ruta de la ficha: origen y destino (con bandera si se la pasa) unidos por una barra que indica
 * cuánto del trayecto lleva hecho. Compartida por las fichas de cargo y de courier.
 */
const props = defineProps<{
  from: string;
  to: string;
  /** Avance 0..1 del ciclo de vida del registro. */
  progress?: number;
}>();

const pct = computed<number>(() =>
  Math.round(Math.min(1, Math.max(0.04, props.progress ?? 0)) * 100),
);
</script>

<style scoped>
.frs {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-weight: 600;
  font-size: 14px;
  white-space: nowrap;
}
.frs-track {
  position: relative;
  width: 64px;
  height: 4px;
  border-radius: 3px;
  background: rgba(var(--v-border-color), var(--v-border-opacity));
  overflow: hidden;
}
.frs-fill {
  position: absolute;
  inset: 0 auto 0 0;
  border-radius: 3px;
  background: rgb(var(--v-theme-primary));
}
</style>
