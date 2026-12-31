<template>
  <!--
    Expedición de un tramo del cargo (recogida o entrega) como ventana encima de la ficha del cargo. Es la MISMA ficha
    que se abre desde el listado courier (ShipmentFicha, modo modal), sin navegación entre registros. Todas las
    ventanas comparten el shipment.store: solo una puede estar abierta a la vez (quien la abre, cierra la otra).
    (El nombre del fichero se conserva por compatibilidad; ya no es un cajón lateral.)
  -->
  <v-dialog
    :model-value="modelValue"
    :z-index="1000"
    width="min(1280px, 96vw)"
    height="94vh"
    scrollable
    content-class="sdo-dialog"
    :data-testid="`shipment-drawer-${location}`"
    @update:model-value="(v) => emit('update:modelValue', v)"
  >
    <v-theme-provider :theme="ui.v2VuetifyThemeName" class="sdo-theme">
      <ShipmentFicha
        mode="modal"
        :view-id="shipmentId"
        @close="close"
        @retry="loadShipment"
      />
    </v-theme-provider>
  </v-dialog>
</template>

<script setup lang="ts">
import { watch, onMounted } from "vue";
import { useShipmentStore } from "@shipment/stores/shipment.store";
import { useUiStore } from "@shipment/stores/ui.store";
import ShipmentFicha from "@shipment/components/shipment/ficha/ShipmentFicha.vue";

const props = withDefaults(
  defineProps<{
    modelValue: boolean;
    /** Expedición a mostrar. */
    shipmentId: number | null;
    /** Lado del que se abría el cajón antiguo; solo identifica la ventana (pruebas). */
    location?: "left" | "right";
    title?: string;
    icon?: string;
  }>(),
  { location: "right", title: "", icon: "mdi-package-variant-closed" },
);
const emit = defineEmits<{ (e: "update:modelValue", v: boolean): void }>();

const store = useShipmentStore();
const ui = useUiStore();

async function loadShipment(): Promise<void> {
  if (props.shipmentId == null) return;
  if (store.id && Number(store.id) === props.shipmentId && store.shipment)
    return;
  await store.load(props.shipmentId);
}

watch(
  () => [props.modelValue, props.shipmentId] as const,
  ([open, id]) => {
    if (open && id != null) void loadShipment();
    if (!open) {
      ui.closeModal(); // cierra cualquier sub-modal que quedara abierto
      ui.closeAllDrawers();
    }
  },
);
onMounted(() => {
  if (props.modelValue) void loadShipment();
});

function close(): void {
  emit("update:modelValue", false);
}
</script>
