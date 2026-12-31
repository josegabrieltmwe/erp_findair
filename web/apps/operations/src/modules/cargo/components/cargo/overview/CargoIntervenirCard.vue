<template>
  <section class="card-tmwe" data-testid="cargo-intervenir">
    <CardHeader
      icon="mdi-lightning-bolt-outline"
      :title="t('platform.ops.intervene')"
    />
    <div class="itv">
      <v-btn
        size="small"
        variant="tonal"
        prepend-icon="mdi-chat-outline"
        @click="ui.openChat()"
      >
        {{ t("platform.ops.intervene_chat") }}
      </v-btn>
      <v-btn
        size="small"
        variant="tonal"
        prepend-icon="mdi-email-fast-outline"
        @click="ui.openCotizacionModal('client')"
      >
        {{ t("platform.ops.intervene_client_offer") }}
      </v-btn>
      <v-btn
        size="small"
        variant="tonal"
        prepend-icon="mdi-airplane"
        @click="ui.openCotizacionModal('carriers')"
      >
        {{ t("platform.ops.intervene_carriers") }}
      </v-btn>
      <v-btn
        size="small"
        variant="tonal"
        prepend-icon="mdi-domain"
        @click="ui.openModal('cliente')"
      >
        {{ t("platform.ops.open_client") }}
      </v-btn>
    </div>
  </section>
</template>

<script setup lang="ts">
import { useI18n } from "vue-i18n";
import { useUiStore } from "@cargo/stores/ui.store";
import CardHeader from "@cargo/components/shell/CardHeader.vue";

/** Atajos a lo que más se hace desde el cuerpo: hablar con el cliente, ofertar y pedir tarifas. */
const { t } = useI18n();
const ui = useUiStore();
</script>

<style scoped>
.itv {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
</style>
