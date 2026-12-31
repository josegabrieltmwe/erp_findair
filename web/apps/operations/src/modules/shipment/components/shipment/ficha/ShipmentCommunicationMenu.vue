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
        data-testid="comm-visibility"
        @click="run(close, () => ui.openModal('partners'))"
      />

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
          rfqPending
            ? t('platform.comm.requests_pending', { n: rfqPending })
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
          partnerPending
            ? t('platform.comm.requests_pending', { n: partnerPending })
            : undefined
        "
        :disabled="state.partnerTotal === 0"
        @click="cmd(close, 'partner_view')"
      />

      <v-divider class="my-1" />
      <v-list-item
        prepend-icon="mdi-email-arrow-right-outline"
        :title="t('shipment.awb.ldv_send_mail')"
        :subtitle="state.awb ? undefined : t('platform.ops.needs_awb')"
        :disabled="!state.awb || state.busy.ldv_mail === true"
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
import { useChatStore } from "@shipment/stores/chat.store";
import {
  useShipmentCommandsStore,
  type ShipmentCommand,
} from "@shipment/stores/shipment_commands.store";

defineProps<{ recipients: ContactRecipient[] }>();

const { t } = useI18n();
const ui = useUiStore();
const chat = useChatStore();
const commands = useShipmentCommandsStore();
const state = commands.state;

const unread = computed<number>(() =>
  chat.hasUnread ? Number(chat.counter?.total ?? 1) || 1 : 0,
);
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
