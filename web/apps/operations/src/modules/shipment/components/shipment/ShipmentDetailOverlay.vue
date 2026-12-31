<template>
  <!--
    Ficha de la expedición como VENTANA sobre el listado (modelo josemaster): el listado queda detrás, atenuado, y
    la ficha se abre encima con anterior / siguiente sobre la cohorte filtrada. El contenido es el mismo que el de
    la página en blanco (ShipmentFicha); aquí solo se pone el marco.

    z-index 1000: por debajo de los cajones laterales de Vuetify (1004), que se abren dentro de la ficha
    (auditoría y tracking), y por encima del listado.
  -->
  <v-dialog
    :model-value="modelValue"
    :z-index="1000"
    width="min(1280px, 96vw)"
    height="94vh"
    scrollable
    content-class="sdo-dialog"
    @update:model-value="(v) => $emit('update:modelValue', v)"
  >
    <!-- La paleta de la ficha (tarjetas, colores) la da su propio tema, sin cambiar el del listado de detrás. -->
    <v-theme-provider :theme="ui.v2VuetifyThemeName" class="sdo-theme">
      <ShipmentFicha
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
import { computed, watch, onMounted, onBeforeUnmount } from "vue";
import ShipmentFicha from "@shipment/components/shipment/ficha/ShipmentFicha.vue";
import { useRoute } from "vue-router";
import { storeToRefs } from "pinia";
import { useShipmentStore } from "@shipment/stores/shipment.store";
import { useUiStore } from "@shipment/stores/ui.store";
import { useRecordNavigator } from "@shipment/composables/useRecordNavigator";

const props = defineProps<{
  modelValue: boolean;
  /** Id de la expedición a mostrar (viene de ?view en el listado). */
  viewId: number | null;
}>();

const emit = defineEmits<{
  (e: "update:modelValue", v: boolean): void;
}>();

const route = useRoute();

const store = useShipmentStore();
const ui = useUiStore();
const { id: storeId } = storeToRefs(store);

// Navegador prev/next sobre la cohorte del listado, en modo overlay
// (push a ?view=). currentId = el id cargado en el store.
const currentId = computed<number | null>(() => storeId.value);
const navigator = useRecordNavigator(currentId, { overlay: true });

/** Carga la expedición cuando cambia viewId (apertura o prev/next). */
async function loadView(): Promise<void> {
  if (props.viewId == null) return;
  await store.load(props.viewId);
}

watch(
  () => props.viewId,
  (v) => {
    if (v != null) void loadView();
  },
);

// Carga la cohorte del navegador a partir del filtro del listado (route.query
// — `view` se ignora al parsear, así que es el mismo cache que el listado).
watch(
  () => props.modelValue,
  (open) => {
    if (open) {
      void navigator.ensureLoaded(route.query, props.viewId);
      void loadView();
    } else {
      ui.closeModal(); // cierra cualquier sub-modal que quedara abierto
      ui.closeAllDrawers(); // y el cajón de chat
    }
  },
);

function close(): void {
  emit("update:modelValue", false);
}

/** Teclas ←/→ para navegar dentro del modal. */
function onKey(e: KeyboardEvent): void {
  if (!props.modelValue) return;
  const tgt = e.target as HTMLElement | null;
  if (tgt && (tgt.matches("input,textarea,select") || tgt.isContentEditable))
    return;
  if (e.key === "ArrowLeft" && navigator.hasPrev.value) {
    e.preventDefault();
    navigator.goPrev();
  } else if (e.key === "ArrowRight" && navigator.hasNext.value) {
    e.preventDefault();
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
.sdo-theme {
  height: 94vh;
  display: flex;
  flex-direction: column;
}
.sdo-dialog {
  max-height: 94vh;
  border-radius: 12px;
  overflow: hidden;
}
</style>
