<template>
  <v-btn
    v-if="step"
    color="primary"
    variant="flat"
    size="small"
    :prepend-icon="step.icon"
    :loading="busy"
    data-testid="cargo-next-step"
    @click="run(step.key)"
  >
    {{ label(step.key) }}
  </v-btn>
</template>

<script setup lang="ts">
import { useCargoNextStep } from "@cargo/composables/useCargoNextStep";

/** Botón primario de la cabecera: la transición que toca ahora según el estado de la oferta. */
const { step, busy, label, run } = useCargoNextStep();
</script>
