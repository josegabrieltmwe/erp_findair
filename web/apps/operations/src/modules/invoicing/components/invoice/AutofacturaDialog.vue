<template>
  <v-dialog
    :model-value="modelValue"
    max-width="560"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <v-card>
      <v-card-title class="text-subtitle-1">
        {{ t("invoicing.autofattura.title") }}
      </v-card-title>
      <v-card-text>
        <div class="text-body-2 text-medium-emphasis mb-3">
          {{ t("invoicing.autofattura.intro") }}
        </div>
        <div v-if="loading" class="d-flex justify-center pa-4">
          <v-progress-circular indeterminate size="28" />
        </div>
        <v-alert
          v-else-if="error"
          type="error"
          variant="tonal"
          density="compact"
        >
          {{ error }}
        </v-alert>
        <template v-else-if="preview">
          <v-select
            v-model="tipo"
            :items="tipoItems"
            :label="t('invoicing.autofattura.operation')"
            :disabled="!canChooseOperazione(preview)"
            density="comfortable"
            variant="outlined"
            hide-details
            class="mb-3"
            @update:model-value="loadPreview"
          />
          <v-table density="compact">
            <tbody>
              <tr>
                <td>{{ t("invoicing.autofattura.document") }}</td>
                <td class="text-end">
                  <strong>{{ preview.tipo_documento }}</strong>
                </td>
              </tr>
              <tr>
                <td>{{ t("invoicing.autofattura.number") }}</td>
                <td class="text-end">
                  {{
                    preview.generada
                      ? (preview.autofattura?.numero_completo ?? "—")
                      : (preview.numero_previsto ?? "—")
                  }}
                </td>
              </tr>
              <tr>
                <td>{{ t("invoicing.autofattura.date") }}</td>
                <td class="text-end">{{ preview.data_documento }}</td>
              </tr>
              <tr>
                <td>{{ t("invoicing.autofattura.vat_rate") }}</td>
                <td class="text-end">
                  {{ preview.aliquota }} %
                  <span v-if="preview.natura">({{ preview.natura }})</span>
                </td>
              </tr>
              <tr>
                <td>{{ t("invoicing.autofattura.taxable") }}</td>
                <td class="text-end">{{ money(preview.imponibile) }}</td>
              </tr>
              <tr>
                <td>{{ t("invoicing.autofattura.vat") }}</td>
                <td class="text-end">{{ money(preview.imposta) }}</td>
              </tr>
            </tbody>
          </v-table>
          <v-alert
            v-for="(w, i) in preview.avvisi"
            :key="i"
            type="warning"
            variant="tonal"
            density="compact"
            class="mt-2"
          >
            {{ w }}
          </v-alert>
          <v-alert
            v-if="action === 'disabled'"
            type="info"
            variant="tonal"
            density="compact"
            class="mt-3"
          >
            {{ t("invoicing.autofattura.disabled") }}
          </v-alert>
          <v-alert
            v-if="generated"
            type="success"
            variant="tonal"
            density="compact"
            class="mt-3"
          >
            {{
              t("invoicing.autofattura.generated", {
                number: generated.autofattura?.numero_completo ?? "",
              })
            }}
            <div v-if="warning !== null" class="mt-1">
              {{ t("invoicing.autofattura.not_queued") }} {{ warning }}
            </div>
          </v-alert>
        </template>
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn variant="text" @click="emit('update:modelValue', false)">
          {{ t("common.close") }}
        </v-btn>
        <v-btn
          v-if="preview && action === 'download'"
          variant="tonal"
          prepend-icon="mdi-download"
          @click="downloadXml"
        >
          {{ t("invoicing.autofattura.download") }}
        </v-btn>
        <v-btn
          v-if="preview && action === 'generate'"
          color="primary"
          :loading="generating"
          @click="generate"
        >
          {{ t("invoicing.autofattura.generate") }}
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { formatAmount } from "@shared/utils/format";
import { localizedErrorText } from "@shared/utils/apiError";
import { einvoiceService, downloadText } from "../../services/einvoice.service";
import {
  TIPOS_OPERAZIONE,
  autofacturaAction,
  canChooseOperazione,
  envioWarning,
  type AutofacturaPreview,
  type AutofacturaResult,
} from "../../services/autofattura.logic";

const props = defineProps<{
  modelValue: boolean;
  invoiceId: number;
  currency?: string;
}>();
const emit = defineEmits<{
  "update:modelValue": [boolean];
  generated: [];
}>();

const { t, te, locale } = useI18n();

const tipo = ref<string>("SERVIZI");
const preview = ref<AutofacturaPreview | null>(null);
const generated = ref<AutofacturaResult | null>(null);
const loading = ref(false);
const generating = ref(false);
const error = ref("");

const tipoItems = computed(() =>
  TIPOS_OPERAZIONE.map((v) => ({
    value: v,
    title: t(`invoicing.autofattura.op.${v}`),
  })),
);
const action = computed(() =>
  preview.value ? autofacturaAction(preview.value) : "disabled",
);
const warning = computed(() =>
  generated.value ? envioWarning(generated.value) : null,
);

function money(v: number): string {
  return formatAmount(v, props.currency || "EUR", locale.value);
}

async function loadPreview(): Promise<void> {
  loading.value = true;
  error.value = "";
  try {
    preview.value = await einvoiceService.autofacturaPreview(
      props.invoiceId,
      tipo.value,
    );
    // Con la autofactura ya generada, el tipo es el guardado.
    if (preview.value.generada && preview.value.tipo_operazione) {
      tipo.value = preview.value.tipo_operazione;
    }
  } catch (e) {
    preview.value = null;
    error.value = localizedErrorText(e, { t, te });
  } finally {
    loading.value = false;
  }
}

async function generate(): Promise<void> {
  generating.value = true;
  error.value = "";
  try {
    generated.value = await einvoiceService.autofacturaGenerate(
      props.invoiceId,
      tipo.value,
    );
    emit("generated");
    await loadPreview();
  } catch (e) {
    error.value = localizedErrorText(e, { t, te });
  } finally {
    generating.value = false;
  }
}

function downloadXml(): void {
  const p = preview.value;
  if (!p?.documento) return;
  downloadText(p.documento, p.filename || "autofattura.xml", "application/xml");
}

watch(
  () => props.modelValue,
  (open) => {
    if (!open) return;
    generated.value = null;
    tipo.value = "SERVIZI";
    void loadPreview();
  },
  { immediate: true },
);
</script>
