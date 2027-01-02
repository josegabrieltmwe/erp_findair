<template>
  <!--
    Un solo menú para hablar con alguien: personas (WhatsApp, e-mail, llamada), conversación con partners,
    cotización y avisos (solicitudes de precio a couriers, ofertas a partners, aviso al courier) y envío de la LDV.
    Las ventanas de cotización las abre la tarjeta Servicio, que las registra en el bus de comandos.
  -->
  <ContactMenu
    :recipients="recipients"
    :label="t('platform.comm.menu')"
    :badge="unread"
    :dot="rfqPending + partnerPending > 0"
    data-testid="comm-menu"
  >
    <template #extra="{ close }">
      <v-list-subheader>{{ t("platform.comm.conversation") }}</v-list-subheader>
      <v-list-item
        prepend-icon="mdi-chat-outline"
        :title="t('platform.comm.chat')"
        data-testid="comm-chat"
        @click="run(close, () => ui.openChat())"
      >
        <template v-if="unread" #append>
          <v-badge :content="unread" color="error" inline />
        </template>
      </v-list-item>
      <v-list-item
        prepend-icon="mdi-account-multiple-outline"
        :title="t('platform.comm.visibility')"
        :subtitle="
          sharedPartners ? t('platform.comm.shared_partners') : undefined
        "
        data-testid="comm-visibility"
        @click="run(close, () => ui.openModal('partners'))"
      >
        <template v-if="sharedPartners" #append>
          <v-badge dot color="success" inline />
        </template>
      </v-list-item>

      <v-divider class="my-1" />
      <v-list-subheader>{{ t("platform.comm.quotes") }}</v-list-subheader>
      <v-list-item
        prepend-icon="mdi-email-fast-outline"
        :title="t('shipment.rfq.open_button')"
        data-testid="comm-rfq-send"
        @click="cmd(close, 'rfq_send')"
      />
      <v-list-item
        prepend-icon="mdi-inbox-arrow-down-outline"
        :title="t('shipment.rfq.view_replies')"
        :subtitle="
          state.rfqTotal
            ? t('platform.comm.requests_summary', {
                r: state.rfqReplied,
                n: state.rfqTotal,
              })
            : undefined
        "
        :disabled="state.rfqTotal === 0"
        @click="cmd(close, 'rfq_view')"
      />
      <v-list-item
        prepend-icon="mdi-bell-outline"
        :title="t('shipment.courier_notice.open_button')"
        :disabled="!state.hasFornitore"
        @click="cmd(close, 'notice_send')"
      />
      <v-list-item
        prepend-icon="mdi-handshake-outline"
        :title="t('shipment.partner_offer.open_button')"
        @click="cmd(close, 'partner_send')"
      />
      <v-list-item
        prepend-icon="mdi-inbox-arrow-down-outline"
        :title="t('shipment.partner_offer.view_replies')"
        :subtitle="
          state.partnerTotal
            ? t('platform.comm.requests_summary', {
                r: state.partnerReplied,
                n: state.partnerTotal,
              })
            : undefined
        "
        :disabled="state.partnerTotal === 0"
        @click="cmd(close, 'partner_view')"
      />

      <v-divider class="my-1" />
      <v-list-item
        prepend-icon="mdi-email-arrow-right-outline"
        :title="t('shipment.awb.ldv_send_mail')"
        :disabled="state.busy.ldv_mail === true"
        @click="cmd(close, 'ldv_mail')"
      />
    </template>
  </ContactMenu>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import ContactMenu, {
  type ContactRecipient,
} from "@shared/detail/ContactMenu.vue";
import { useUiStore } from "@shipment/stores/ui.store";
import { useRecordChatUnread } from "@shared/detail/useRecordChatUnread";
import { useShipmentStore } from "@shipment/stores/shipment.store";
import {
  useShipmentCommandsStore,
  type ShipmentCommand,
} from "@shipment/stores/shipment_commands.store";

defineProps<{ recipients: ContactRecipient[] }>();

const { t } = useI18n();
const ui = useUiStore();
const commands = useShipmentCommandsStore();
const state = commands.state;

const shipmentStore = useShipmentStore();
/** Mensajes sin leer de ESTA expedición (no el contador global del chat). */
const unread = useRecordChatUnread(
  computed<number | null>(() => Number(shipmentStore.shipment?.id) || null),
  "express",
);
/** Hay partners con visibilidad sobre la expedición (id_partner_show1/2 informados). */
const sharedPartners = computed<boolean>(() => {
  const s = shipmentStore.shipment as unknown as Record<string, unknown> | null;
  return [s?.id_partner_show1, s?.id_partner_show2].some(
    (x) => x && String(x) !== "0",
  );
});
const rfqPending = computed<number>(() =>
  Math.max(0, state.rfqTotal - state.rfqReplied),
);
const partnerPending = computed<number>(() =>
  Math.max(0, state.partnerTotal - state.partnerReplied),
);

function run(close: () => void, fn: () => void): void {
  close();
  fn();
}
function cmd(close: () => void, c: ShipmentCommand): void {
  close();
  void commands.run(c);
}
</script>
