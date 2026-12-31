<template>
  <!--
    Ficha del cargo como VENTANA sobre el listado (modelo josemaster); el contenido es el mismo que el de la página en
    blanco (CargoFicha). z-index 1000: por debajo de los cajones de Vuetify (1004) que se abren dentro de la ficha.
  -->
  <v-dialog
    :model-value="modelValue"
    :z-index="1000"
    width="min(1280px, 96vw)"
    height="94vh"
    scrollable
    content-class="cdo-dialog"
    @update:model-value="(v) => $emit('update:modelValue', v)"
  >
    <v-theme-provider :theme="ui.v2VuetifyThemeName" class="cdo-theme">
      <CargoFicha
        mode="modal"
        :view-id="viewId"
        :navigator="navigator"
        @close="close"
        @retry="loadView"
      />
    </v-theme-provider>
  </v-dialog>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, watch } from "vue";
import { useRoute } from "vue-router";
import { storeToRefs } from "pinia";
import { useCargoStore } from "@cargo/stores/cargo.store";
import { useUiStore } from "@cargo/stores/ui.store";
import { useRecordNavigator } from "@cargo/composables/useRecordNavigator";
import CargoFicha from "@cargo/components/cargo/ficha/CargoFicha.vue";

const props = defineProps<{ modelValue: boolean; viewId: number | null }>();
const emit = defineEmits<{ (e: "update:modelValue", value: boolean): void }>();

const route = useRoute();

const store = useCargoStore();
const ui = useUiStore();
const { id: storeId } = storeToRefs(store);
const currentId = computed<number | null>(() => storeId.value);
const navigator = useRecordNavigator(currentId, { overlay: true });

async function loadView(): Promise<void> {
  if (props.viewId != null) await store.load(props.viewId);
}

watch(
  () => props.viewId,
  (id) => {
    if (id != null) void loadView();
  },
);
watch(
  () => props.modelValue,
  (open) => {
    if (open) {
      void navigator.ensureLoaded(route.query, props.viewId);
      void loadView();
    } else {
      ui.closeModal();
      ui.closeAllDrawers();
    }
  },
);

function close(): void {
  emit("update:modelValue", false);
}

function onKey(event: KeyboardEvent): void {
  if (!props.modelValue) return;
  const target = event.target as HTMLElement | null;
  if (
    target &&
    (target.matches("input,textarea,select") || target.isContentEditable)
  )
    return;
  if (event.key === "ArrowLeft" && navigator.hasPrev.value) {
    event.preventDefault();
    navigator.goPrev();
  } else if (event.key === "ArrowRight" && navigator.hasNext.value) {
    event.preventDefault();
    navigator.goNext();
  }
}

onMounted(() => {
  document.addEventListener("keydown", onKey);
  if (props.modelValue) {
    void navigator.ensureLoaded(route.query, props.viewId);
    void loadView();
  }
});
onBeforeUnmount(() => document.removeEventListener("keydown", onKey));
</script>

<style>
/* Sin scoped: el contenido del v-dialog se teleporta fuera del componente. */
.cdo-theme {
  height: 94vh;
  display: flex;
  flex-direction: column;
}
/* El contenedor del diálogo recibe el foco (tabindex -1): sin contorno azul alrededor de toda la ficha. */
.cdo-dialog:focus,
.cdo-dialog:focus-visible {
  outline: none;
}
.cdo-dialog {
  max-height: 94vh;
  border-radius: 12px;
  overflow: hidden;
}
</style>
