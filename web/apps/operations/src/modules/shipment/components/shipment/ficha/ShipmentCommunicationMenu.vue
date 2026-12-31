<template>
  <!--
    Un solo menú para hablar con alguien: personas (WhatsApp, e-mail, llamada), chat con partners, solicitudes a
    couriers y visibilidad de partners. Sustituye a los iconos sueltos de la barra y al botón «Contactar» aparte.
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
        prepend-icon="mdi-email-fast-outline"
        :title="t('platform.comm.requests')"
        :subtitle="
          pending
            ? t('platform.comm.requests_pending', { n: pending })
            : undefined
        "
        data-testid="comm-requests"
        @click="run(close, scrollToQuoteMenu)"
      />
      <v-list-item
        prepend-icon="mdi-account-multiple-outline"
        :title="t('platform.comm.visibility')"
        data-testid="comm-visibility"
        @click="run(close, () => ui.openModal('partners'))"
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
import { useExpressOffersStore } from "@shipment/stores/express_offers.store";
import { usePartnerOffersStore } from "@shipment/stores/partner_offers.store";

defineProps<{ recipients: ContactRecipient[] }>();

const { t } = useI18n();
const ui = useUiStore();
const chat = useChatStore();
const rfqStore = useExpressOffersStore();
const partnerStore = usePartnerOffersStore();

const unread = computed<number>(() =>
  chat.hasUnread ? Number(chat.counter?.total ?? 1) || 1 : 0,
);

/** Solicitudes enviadas (a couriers y partners) que aún no han contestado. */
function pendingOf(rows: Array<{ data_risp?: string | null }>): number {
  return rows.filter(
    (o) => !o.data_risp || o.data_risp === "0000-00-00 00:00:00",
  ).length;
}
const pending = computed<number>(
  () => pendingOf(rfqStore.offers) + pendingOf(partnerStore.offers),
);

function run(close: () => void, fn: () => void): void {
  close();
  fn();
}

/** Lleva al menú de cotización de la tarjeta Servicio (donde viven las solicitudes). */
function scrollToQuoteMenu(): void {
  document
    .querySelector("[data-quote-menu]")
    ?.scrollIntoView({ behavior: "smooth", block: "center" });
}
</script>
