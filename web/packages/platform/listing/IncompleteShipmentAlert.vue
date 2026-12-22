<template>
  <!--
    Icono de alerta naranja de «expedición incompleta» para las filas de los listados (express y cargo).
    El tooltip dice que la expedición está incompleta, qué datos faltan y que no se puede marcar como controlada.
    Los textos llegan ya traducidos: el componente no conoce ningún idioma.
  -->
  <v-tooltip location="top" max-width="320">
    <template #activator="{ props: tip }">
      <v-icon
        v-bind="tip"
        icon="mdi-alert"
        color="orange-darken-2"
        size="18"
        role="img"
        :aria-label="title"
        class="incomplete-alert"
        data-testid="incomplete-alert"
      />
    </template>
    <div class="font-weight-medium" data-testid="incomplete-alert-title">
      {{ title }}
    </div>
    <div v-if="detail" data-testid="incomplete-alert-detail">{{ detail }}</div>
    <div v-if="hint" class="text-caption">{{ hint }}</div>
  </v-tooltip>
</template>

<script setup lang="ts">
defineProps<{
  /** «Expedición incompleta». */
  title: string;
  /** «Falta: peso, proveedor» (opcional). */
  detail?: string;
  /** «No se puede marcar como controlada hasta completarla.» (opcional). */
  hint?: string;
}>();
</script>

<style scoped>
.incomplete-alert {
  vertical-align: middle;
  margin-right: 4px;
  cursor: help;
}
</style>
