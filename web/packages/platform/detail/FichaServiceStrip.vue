<template>
  <!-- Línea de servicio de la ficha: nodos unidos por una línea; uno apagado/ámbar es un paso que falta. -->
  <div class="fss" role="list" data-testid="ficha-service-strip">
    <template v-for="(n, i) in nodes" :key="n.key">
      <u v-if="i > 0" class="fss-l" />
      <component
        :is="n.clickable ? 'button' : 'span'"
        class="fss-n"
        :class="n.ok ? 'fss-n--ok' : 'fss-n--miss'"
        role="listitem"
        :title="n.title"
        :type="n.clickable ? 'button' : undefined"
        :data-testid="`fss-${n.key}`"
        @click="n.clickable && emit('select', n.key)"
      >
        <i class="fss-d" />{{ n.label }}
      </component>
    </template>
  </div>
</template>

<script setup lang="ts">
export interface ServiceNode {
  key: string;
  label: string;
  /** Verde si el paso está hecho/creado, ámbar si falta. */
  ok: boolean;
  title?: string;
  /** Si se puede pulsar (p. ej. abrir la pestaña del tramo). */
  clickable?: boolean;
}

defineProps<{ nodes: ServiceNode[] }>();
const emit = defineEmits<{ (e: "select", key: string): void }>();
</script>

<style scoped>
.fss {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 2px 2px 10px;
  font-size: 12.5px;
}
.fss-n {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 2px 8px;
  border: 0;
  border-radius: 12px;
  background: transparent;
  font: inherit;
  color: inherit;
}
button.fss-n {
  cursor: pointer;
}
.fss-n--ok .fss-d {
  background: rgb(var(--v-theme-success));
}
.fss-n--miss {
  color: rgb(var(--v-theme-warning));
}
.fss-n--miss .fss-d {
  background: rgb(var(--v-theme-warning));
}
.fss-d {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  display: inline-block;
}
.fss-l {
  flex: 0 1 36px;
  height: 2px;
  background: rgba(var(--v-border-color), var(--v-border-opacity));
  text-decoration: none;
}
</style>
