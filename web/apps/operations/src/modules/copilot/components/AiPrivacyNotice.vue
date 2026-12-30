<template>
  <v-dialog v-model="open" max-width="620" scrollable>
    <template #activator="{ props: activator }">
      <v-btn
        v-bind="activator"
        variant="text"
        size="x-small"
        class="mx-2 align-self-start"
        data-testid="ai-privacy-link"
      >
        {{ t("copilot.privacy.link") }}
      </v-btn>
    </template>
    <v-card data-testid="ai-privacy-notice">
      <v-card-title class="text-wrap">{{
        t("copilot.privacy.title")
      }}</v-card-title>
      <v-card-text class="text-body-2">
        <p v-for="key in paragraphs" :key="key" class="mb-3">
          {{ t(`copilot.privacy.${key}`) }}
        </p>
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn variant="tonal" @click="open = false">{{
          t("copilot.privacy.close")
        }}</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";

/** Aviso de protección de datos de la IA. El párrafo de voz solo si se transcribe. */
const props = defineProps<{ transcribed: boolean }>();
const { t } = useI18n();
const open = ref(false);
const paragraphs = computed(() => [
  "who",
  "why",
  "content",
  ...(props.transcribed ? ["voice"] : []),
  "rights",
]);
</script>
