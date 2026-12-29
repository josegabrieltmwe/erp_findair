<template>
  <!-- Vista completa del copiloto (el panel flotante usa la misma columna de chat). -->
  <div class="copilot-page">
    <CopilotPanel />
  </div>
</template>

<script setup lang="ts">
import CopilotPanel from "../components/CopilotPanel.vue";
</script>

<style scoped>
.copilot-page {
  height: calc(100vh - 112px); /* minus the shared two-row topbar */
}
</style>
