<script setup lang="ts">
/**
 * Enviar la factura por correo al cliente (paridad con `fatt_send.php`). Muestra los destinatarios que constan del
 * cliente (correo de la sede de facturación y contactos de contabilidad), deja quitar a alguno y lista los últimos
 * envíos. El API solo admite direcciones que ya consten del cliente; el envío es asíncrono.
 */
import { ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { localizedErrorText } from "@shared/utils/apiError";
import {
  einvoiceService,
  type InvoiceMailInfo,
} from "../../services/einvoice.service";

const props = defineProps<{ modelValue: boolean; invoiceId: number }>();
const emit = defineEmits<{
  (e: "update:modelValue", v: boolean): void;
  (e: "sent", to: string[]): void;
}>();

const { t, te } = useI18n();
const loading = ref(false);
const sending = ref(false);
const error = ref<string | null>(null);
const info = ref<InvoiceMailInfo | null>(null);
const chosen = ref<string[]>([]);

watch(
  () => props.modelValue,
  async (open) => {
    if (!open) return;
    info.value = null;
    error.value = null;
    chosen.value = [];
    loading.value = true;
    try {
      info.value = await einvoiceService.mailInfo(props.invoiceId);
      chosen.value = [...info.value.recipients.to];
    } catch (e) {
      error.value = localizedErrorText(e, { t, te });
    } finally {
      loading.value = false;
    }
  },
);

async function send(): Promise<void> {
  if (!info.value || !chosen.value.length) return;
  sending.value = true;
  error.value = null;
  try {
    // Si no se quitó a nadie se omite `to` y el servidor usa todos los del cliente.
    const subset =
      chosen.value.length === info.value.recipients.to.length
        ? undefined
        : chosen.value;
    const res = await einvoiceService.sendEmail(props.invoiceId, subset);
    emit("sent", res.sent_to ?? chosen.value);
    emit("update:modelValue", false);
  } catch (e) {
    error.value = localizedErrorText(e, { t, te });
  } finally {
    sending.value = false;
  }
}

function when(s: string): string {
  return s ? s.slice(0, 16).replace("T", " ") : "";
}
</script>

<template>
  <v-dialog
    :model-value="modelValue"
    max-width="620"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <v-card>
      <v-card-title class="text-subtitle-1">{{
        t("invoicing.email.title")
      }}</v-card-title>
      <v-card-text>
        <v-progress-linear
          v-if="loading"
          indeterminate
          :aria-label="t('invoicing.email.loading')"
        />
        <v-alert
          v-if="error"
          type="error"
          variant="tonal"
          density="compact"
          class="mb-3"
        >
          {{ error }}
        </v-alert>
        <template v-if="info">
          <div class="text-body-2 font-weight-medium">
            {{ t("invoicing.email.recipients") }}
          </div>
          <div class="text-caption mb-1">
            {{ t("invoicing.email.recipients_hint") }}
          </div>
          <v-checkbox
            v-for="m in info.recipients.to"
            :key="m"
            v-model="chosen"
            :value="m"
            :label="m"
            density="compact"
            hide-details
          />
          <v-alert
            v-if="!info.recipients.to.length"
            type="warning"
            variant="tonal"
            density="compact"
          >
            {{ t("invoicing.email.no_recipients") }}
          </v-alert>
          <div v-else-if="!chosen.length" class="text-caption text-error mt-1">
            {{ t("invoicing.email.choose_one") }}
          </div>

          <div class="text-body-2 font-weight-medium mt-4 mb-1">
            {{ t("invoicing.email.history") }}
          </div>
          <div
            v-if="!info.sends.length"
            class="text-caption text-medium-emphasis"
          >
            {{ t("invoicing.email.history_empty") }}
          </div>
          <v-table v-else density="compact">
            <tbody>
              <tr v-for="s in info.sends" :key="s.id">
                <td class="text-no-wrap">{{ when(s.insert_datetime) }}</td>
                <td>{{ s.dest_msg }}</td>
                <td>
                  <v-chip
                    size="x-small"
                    label
                    :color="
                      s.esito === 'OK'
                        ? 'success'
                        : s.esito === 'KO'
                          ? 'error'
                          : undefined
                    "
                  >
                    {{ s.esito || "—" }}
                  </v-chip>
                </td>
              </tr>
            </tbody>
          </v-table>
        </template>
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn variant="text" @click="emit('update:modelValue', false)">{{
          t("invoicing.edit.cancel")
        }}</v-btn>
        <v-btn
          color="primary"
          prepend-icon="mdi-email-fast-outline"
          :loading="sending"
          :disabled="!info || !chosen.length"
          @click="send"
        >
          {{ t("invoicing.email.send") }}
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>
