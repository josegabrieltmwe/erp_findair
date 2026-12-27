<template>
  <!-- Fila etiqueta / valor del modal de confirmación del proveedor (InfoRow depende de los estilos de las tarjetas). -->
  <div class="sir">
    <v-icon :icon="icon" size="18" class="sir-icon" />
    <span class="sir-title">{{ title }}</span>
    <span class="sir-value">{{ value }}</span>
  </div>
</template>

<script setup lang="ts">
defineProps<{ icon: string; title: string; value: string | number }>();
</script>

<style scoped>
.sir {
  display: flex;
  align-items: baseline;
  gap: 8px;
  padding: 6px 0;
  border-bottom: 1px solid rgba(var(--v-border-color), 0.12);
}
.sir-icon {
  flex: none;
  align-self: center;
  opacity: 0.7;
}
.sir-title {
  flex: none;
  font-size: 12px;
  opacity: 0.7;
}
.sir-value {
  flex: 1;
  min-width: 0;
  text-align: right;
  font-weight: 600;
  overflow-wrap: anywhere;
}
</style>
