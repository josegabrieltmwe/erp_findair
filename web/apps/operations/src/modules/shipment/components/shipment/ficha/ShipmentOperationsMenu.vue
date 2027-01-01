<template>
  <!--
    Botón «⋯ Más operaciones»: todo lo que se HACE sobre la expedición, agrupado. Lo que es hablar con alguien vive
    en «Comunicación». Las operaciones con diálogo (LDV, etiquetas, AWB, anular, borrar) las ejecuta la tarjeta
    Servicio, que las registra en el bus de comandos; aquí solo se lanzan.
  -->
  <v-menu location="bottom end" offset="4">
    <template #activator="{ props: menuProps }">
      <v-btn
        v-bind="menuProps"
        icon="mdi-dots-horizontal"
        variant="tonal"
        size="small"
        :title="t('platform.ops.menu')"
        :aria-label="t('platform.ops.menu')"
        data-testid="ops-menu-btn"
      />
    </template>

    <v-list density="compact" class="ops-menu" data-testid="ops-menu">
      <div class="ops-cols">
        <div class="ops-col">
          <v-list-subheader>{{ t("platform.ops.client") }}</v-list-subheader>
          <v-list-item
            prepend-icon="mdi-domain"
            :title="t('platform.ops.open_client')"
            :disabled="!clientId"
            @click="openClient"
          />
          <v-list-item
            prepend-icon="mdi-package-variant-closed"
            :title="t('platform.ops.client_shipments')"
            :disabled="!clientId"
            @click="clientShipments"
          />
          <v-list-item
            prepend-icon="mdi-receipt-text-outline"
            :title="t('platform.ops.client_invoices')"
            :disabled="!clientId"
            @click="clientInvoices"
          />

          <v-divider class="my-1" />
          <v-list-subheader>{{ t("platform.ops.documents") }}</v-list-subheader>
          <v-list-item
            prepend-icon="mdi-printer"
            :title="t('shipment.awb.ldv_print')"
            :disabled="busy('ldv_print')"
            @click="cmd('ldv_print')"
          />
          <v-list-item
            prepend-icon="mdi-image-outline"
            :title="t('shipment.awb.ldv_view_image')"
            @click="cmd('ldv_image')"
          />
          <v-list-item
            prepend-icon="mdi-file-pdf-box"
            :title="t('shipment.awb.ldv_download_pdf')"
            :disabled="busy('ldv_pdf')"
            @click="cmd('ldv_pdf')"
          />
          <v-list-item
            prepend-icon="mdi-truck-fast-outline"
            :title="t('shipment.awb.print_courier_label')"
            :subtitle="hasAwb ? undefined : t('platform.ops.needs_awb')"
            :disabled="!hasAwb || busy('label_print')"
            @click="cmd('label_print')"
          />
          <v-list-item
            prepend-icon="mdi-eye-outline"
            :title="t('shipment.awb.view_courier_labels')"
            :subtitle="hasAwb ? undefined : t('platform.ops.needs_awb')"
            :disabled="!hasAwb"
            @click="cmd('labels_view')"
          />
          <v-list-item
            prepend-icon="mdi-file-pdf-box"
            :title="t('shipment.awb.download_courier_pdf')"
            :subtitle="hasAwb ? undefined : t('platform.ops.needs_awb')"
            :disabled="!hasAwb"
            @click="cmd('labels_pdf')"
          />
          <v-list-item
            prepend-icon="mdi-email-arrow-right-outline"
            :title="t('shipment.label_share.menu_title')"
            :subtitle="hasAwb ? undefined : t('platform.ops.needs_awb')"
            :disabled="!hasAwb"
            @click="cmd('labels_share')"
          />
        </div>
        <div class="ops-col">
          <v-list-subheader>{{ t("platform.ops.courier") }}</v-list-subheader>
          <v-list-item
            prepend-icon="mdi-truck-plus-outline"
            :title="t('shipment.awb.generate_awb')"
            :subtitle="hasAwb ? t('platform.ops.already_generated') : undefined"
            :disabled="
              hasAwb || !commands.state.hasCourier || busy('awb_generate')
            "
            @click="cmd('awb_generate')"
          />
          <v-list-item
            prepend-icon="mdi-cancel"
            :title="t('shipment.awb.cancel_courier')"
            :subtitle="hasAwb ? undefined : t('platform.ops.needs_awb')"
            :disabled="!hasAwb || busy('awb_cancel')"
            @click="cmd('awb_cancel')"
          />

          <v-divider class="my-1" />
          <v-list-subheader>{{ t("platform.ops.verify") }}</v-list-subheader>
          <v-list-item
            prepend-icon="mdi-flag-outline"
            :title="t('shipment.cards.verifiche.flags')"
            @click="ui.openModal('flags')"
          />
          <v-list-item
            prepend-icon="mdi-truck-check-outline"
            :title="t('shipment.cards.verifiche.supplier_check')"
            @click="ui.openModal('checkforn')"
          />
          <v-list-item
            prepend-icon="mdi-receipt-text-plus-outline"
            :title="t('platform.next_step.invoice')"
            :disabled="!clientId"
            @click="bill"
          />
          <v-list-item
            prepend-icon="mdi-file-document-multiple-outline"
            :title="t('shipment.cards.accessori.proforma')"
            @click="ui.openModal('proforma')"
          />
          <v-list-item
            prepend-icon="mdi-currency-eur"
            :title="t('shipment.cards.accessori.cod')"
            @click="ui.openModal('cod')"
          />
          <v-list-item
            prepend-icon="mdi-history"
            :title="t('shipment.layout.audit_trail')"
            @click="ui.openAudit()"
          />

          <v-divider class="my-1" />
          <v-list-subheader>{{ t("platform.ops.fix") }}</v-list-subheader>
          <v-list-item
            prepend-icon="mdi-restart"
            :title="t('shipment.awb.reset_awb')"
            :subtitle="hasAwb ? undefined : t('platform.ops.needs_awb')"
            base-color="error"
            :disabled="!hasAwb"
            @click="cmd('awb_reset')"
          />
          <v-list-item
            prepend-icon="mdi-delete-outline"
            :title="t('shipment.awb.delete_shipment')"
            base-color="error"
            @click="cmd('shipment_delete')"
          />
        </div>
      </div>
    </v-list>
  </v-menu>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { storeToRefs } from "pinia";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";
import { useShipmentStore } from "@shipment/stores/shipment.store";
import { useUiStore } from "@shipment/stores/ui.store";
import {
  useShipmentCommandsStore,
  type ShipmentCommand,
} from "@shipment/stores/shipment_commands.store";
import { shipmentBillUrl } from "@shipment/utils/billUrl";

const { t } = useI18n();
const router = useRouter();
const ui = useUiStore();
const commands = useShipmentCommandsStore();
const { shipment } = storeToRefs(useShipmentStore());

const clientId = computed<number>(() =>
  Number(
    (shipment.value as { id_cliente?: string | number } | null)?.id_cliente ??
      0,
  ),
);
const hasAwb = computed<boolean>(() => commands.state.awb !== "");

function busy(c: ShipmentCommand): boolean {
  return commands.state.busy[c] === true;
}
function cmd(c: ShipmentCommand): void {
  void commands.run(c);
}

function openClient(): void {
  void router.push({
    name: "anagrafica-detail",
    params: { id: String(clientId.value) },
  });
}
function clientShipments(): void {
  void router.push({
    name: "shipment-list",
    query: { id_cliente: String(clientId.value) },
  });
}
function clientInvoices(): void {
  void router.push({
    name: "invoicing",
    query: { id_anagrafica: String(clientId.value) },
  });
}
function bill(): void {
  window.open(
    shipmentBillUrl(clientId.value, Number(shipment.value?.id ?? 0)),
    "_blank",
    "noopener",
  );
}
</script>

<style scoped>
/* Dos columnas: el menú es largo y en una sola se sale de la pantalla. En ventanas estrechas vuelve a una. */
.ops-cols {
  display: grid;
  grid-template-columns: repeat(2, minmax(260px, 1fr));
  width: min(600px, 94vw);
}
.ops-col + .ops-col {
  border-left: 1px solid rgb(var(--v-theme-on-surface), 0.08);
}
@media (max-width: 640px) {
  .ops-cols {
    grid-template-columns: 1fr;
    width: min(320px, 94vw);
  }
  .ops-col + .ops-col {
    border-left: 0;
    border-top: 1px solid rgb(var(--v-theme-on-surface), 0.08);
  }
}
</style>
