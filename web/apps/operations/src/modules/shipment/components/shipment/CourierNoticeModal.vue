<template>
  <EmailComposer
    :model-value="modelValue"
    :adapter="adapter"
    @update:model-value="emit('update:modelValue', $event)"
  />
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { EmailComposer } from "@shared/email";
import type {
  EmailComposerModel,
  EmailPreview,
  EmailScenarioAdapter,
  Recipient,
} from "@shared/email";
import { expressOffersService } from "@shipment/services/express_offers.service";

/** Notificaciones y especificaciones de la expedición al courier que la lleva. */
const props = defineProps<{ modelValue: boolean; shipmentId: number }>();
const emit = defineEmits<{ "update:modelValue": [boolean] }>();

const { t } = useI18n();

const adapter = computed<EmailScenarioAdapter>(() => ({
  scenario: "courier_notice",
  title: t("shipment.courier_notice.title"),
  subtitle: t("shipment.courier_notice.intro"),
  icon: "mdi-truck-check-outline",
  supportsPreview: true,
  supportsManualRecipients: true,
  supportsCc: true,
  supportsAttachments: false,
  supportsLangSelect: false,
  supportsNote: false,
  langItems: () => [],
  defaultLang: () => "",
  async loadRecipients(): Promise<Recipient[]> {
    if (!props.shipmentId) return [];
    const courier = (await expressOffersService.noticeDraft(props.shipmentId))
      ?.courier;
    if (!courier) return [];
    return [
      {
        id: courier.id,
        name: courier.name,
        addresses: courier.addresses,
        selectedAddresses: courier.selected,
        preselected: true,
        source: "catalog" as const,
      },
    ];
  },
  async preview(): Promise<EmailPreview | null> {
    if (!props.shipmentId) return null;
    const draft = await expressOffersService.noticeDraft(props.shipmentId);
    if (!draft) return null;
    return {
      subject: draft.subject,
      body: draft.body,
      from: "",
      lang: "",
      tipo: "courier_notice",
    };
  },
  async send(model: EmailComposerModel) {
    const emails = model.recipients.flatMap((r) =>
      r.addresses ? (r.selectedAddresses ?? []) : r.email ? [r.email] : [],
    );
    if (!emails.length) {
      return { sent: 0, errors: [t("shipment.courier_notice.no_recipient")] };
    }
    const cc = model.cc
      .map((r) => r.email ?? "")
      .filter((e) => e.includes("@"));
    const r = await expressOffersService.notifyCourier(
      props.shipmentId,
      emails,
      cc,
      model.subject,
      model.bodyHtml,
    );
    return r.success
      ? { sent: 1, errors: [] }
      : {
          sent: 0,
          errors: [r.error ?? t("shipment.courier_notice.send_failed")],
        };
  },
}));
</script>
