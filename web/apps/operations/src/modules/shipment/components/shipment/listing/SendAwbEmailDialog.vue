<template>
  <AppDialog
    :open="modelValue"
    :title="
      t(
        isLdv
          ? 'listing.bulk.send_ldv_email_dialog_title'
          : 'listing.bulk.send_label_email_dialog_title',
      )
    "
    icon="mdi-email-arrow-right-outline"
    size="sm"
    @close="emit('update:modelValue', false)"
  >
    <p class="text-caption text-medium-emphasis mb-3">
      {{
        t(
          isLdv
            ? "listing.bulk.send_ldv_email_dialog_sub"
            : "listing.bulk.send_label_email_dialog_sub",
          { count },
        )
      }}
    </p>

    <RecipientPicker
      v-model="recipients"
      :audience="[]"
      :label="t('listing.bulk.send_label_email_recipients')"
      allow-manual
    />

    <RecipientPicker
      v-model="ccRecipients"
      :audience="[]"
      :label="t('listing.bulk.send_label_email_cc')"
      class="mt-3"
      allow-manual
    />

    <template v-if="!isLdv">
      <v-radio-group
        v-model="format"
        :label="t('listing.bulk.send_label_email_format')"
        density="compact"
        inline
        hide-details="auto"
        class="mt-3"
      >
        <v-radio
          :label="t('listing.bulk.send_label_email_format_pdf')"
          value="pdf"
        />
        <v-radio
          :label="t('listing.bulk.send_label_email_format_image')"
          value="image"
        />
      </v-radio-group>
      <p class="text-caption text-medium-emphasis mt-1">
        {{
          format === "image"
            ? t("listing.bulk.send_label_email_format_image_hint")
            : t("listing.bulk.send_label_email_format_pdf_hint")
        }}
      </p>
    </template>

    <v-radio-group
      v-model="grouping"
      :label="t('listing.bulk.send_label_email_grouping')"
      density="compact"
      hide-details="auto"
      class="mt-3"
    >
      <v-radio
        :label="t('listing.bulk.send_label_email_grouping_per_shipment')"
        value="per_shipment"
      />
      <v-radio
        :label="t('listing.bulk.send_label_email_grouping_combined')"
        value="combined"
      />
    </v-radio-group>
    <p
      v-if="grouping === 'combined' && count > MAX_COMBINED"
      class="text-caption text-error mt-1"
    >
      {{
        t("listing.bulk.send_label_email_combined_too_many", {
          max: MAX_COMBINED,
        })
      }}
    </p>

    <template #actions>
      <v-spacer />
      <v-btn variant="text" @click="emit('update:modelValue', false)">{{
        t("common.cancel")
      }}</v-btn>
      <v-btn
        variant="flat"
        color="primary"
        :disabled="!canSubmit"
        @click="submit"
      >
        {{ t("common.next") }}
      </v-btn>
    </template>
  </AppDialog>
</template>

<script setup lang="ts">
/**
 * Paso 1 (destinatarios + opciones) del envío masivo de etiquetas por correo:
 * recoge destinatarios/CC, formato (PDF/imagen) y agrupación (un correo por
 * expedición o uno solo con todas) antes de entrar al flujo estándar de
 * useBulkRun (confirmación con el recuento, aplicar, resumen de
 * aplicadas/omitidas) — mismo patrón que BulkAddSupplementDialog. No llama al
 * API: solo emite `pick`. Con `docType="ldv"` sirve igual para enviar la LDV (siempre PDF, sin formato).
 */
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import AppDialog from "@shared/ui/AppDialog.vue";
import { RecipientPicker, type Recipient } from "@shared/email";
import type {
  LabelShareFormat,
  LabelShareGrouping,
} from "@shipment/services/label_share.service";

/** Mismo tope que Courier_Label_Email_Bulk_Controller::MAX_COMBINED (backend). */
const MAX_COMBINED = 25;

const props = withDefaults(
  defineProps<{
    modelValue: boolean;
    count: number;
    /** Documento a enviar: la etiqueta (AWB) del courier o la LDV (siempre PDF, sin elegir formato). */
    docType?: "courier_label" | "ldv";
  }>(),
  { docType: "courier_label" },
);
const isLdv = computed(() => props.docType === "ldv");

const emit = defineEmits<{
  "update:modelValue": [value: boolean];
  pick: [
    payload: {
      recipients: string[];
      cc: string[];
      format: LabelShareFormat;
      grouping: LabelShareGrouping;
    },
  ];
}>();

const { t } = useI18n();

const recipients = ref<Recipient[]>([]);
const ccRecipients = ref<Recipient[]>([]);
const format = ref<LabelShareFormat>("pdf");
const grouping = ref<LabelShareGrouping>("per_shipment");

watch(
  () => props.modelValue,
  (open) => {
    if (open) {
      recipients.value = [];
      ccRecipients.value = [];
    }
  },
);

const canSubmit = computed(() => {
  if (recipients.value.length === 0) return false;
  if (grouping.value === "combined" && props.count > MAX_COMBINED) return false;
  return true;
});

function emailsOf(list: Recipient[]): string[] {
  return list.map((r) => (r.email ?? "").trim()).filter((e) => e !== "");
}

function submit(): void {
  if (!canSubmit.value) return;
  emit("pick", {
    recipients: emailsOf(recipients.value),
    cc: emailsOf(ccRecipients.value),
    format: isLdv.value ? "pdf" : format.value,
    grouping: grouping.value,
  });
}
</script>
