<template>
  <AppDialog
    :open="modelValue"
    :title="t('shipment.awb.delete_dialog_title')"
    icon="mdi-delete-outline"
    icon-color="error"
    size="confirm"
    @close="emit('update:modelValue', false)"
  >
    <p class="mb-2">{{ t("shipment.awb.delete_dialog_body") }}</p>
    <p class="text-caption text-medium-emphasis">
      {{ t("shipment.awb.delete_dialog_note") }}
    </p>
    <template #actions>
      <v-spacer />
      <v-btn variant="text" @click="emit('update:modelValue', false)">{{
        t("common.cancel")
      }}</v-btn>
      <v-btn variant="flat" color="error" :loading="deleting" @click="submit">
        {{ t("shipment.awb.delete_confirm") }}
      </v-btn>
    </template>
  </AppDialog>
</template>

<script setup lang="ts">
/**
 * Soft-delete (stato='O') de la expedicion completa — distinto de "Anular en
 * el courier" (que cancela la reserva real y archiva el AWB, sin tocar stato).
 * El backend rechaza con el motivo exacto (facturado, AWB enviado, entregado)
 * via can_delete_shipment; se muestra tal cual, sin traducir el texto.
 */
import { ref } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";
import AppDialog from "@shared/ui/AppDialog.vue";
import { useToastStore } from "@shipment/stores/toast.store";
import { shipmentService } from "@shipment/services/shipment.service";

const props = defineProps<{
  modelValue: boolean;
  shipmentId: number;
}>();

const emit = defineEmits<{
  "update:modelValue": [value: boolean];
}>();

const { t } = useI18n();
const toasts = useToastStore();
const router = useRouter();
const deleting = ref(false);

async function submit(): Promise<void> {
  if (!props.shipmentId || deleting.value) return;
  deleting.value = true;
  try {
    const r = await shipmentService.delete(props.shipmentId);
    if (!r.success) {
      toasts.push(
        "error",
        r.error ?? t("shipment.awb.toast_delete_failed"),
      );
      return;
    }
    toasts.push("success", t("shipment.awb.toast_shipment_deleted"));
    emit("update:modelValue", false);
    router.push({ name: "shipment-list" }).catch(() => {
      // Hard fallback if the router push is rejected mid-navigation.
    });
  } catch (e) {
    toasts.push("error", (e as Error).message);
  } finally {
    deleting.value = false;
  }
}
</script>
