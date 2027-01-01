<template>
  <!-- «⋯ Más operaciones» del cargo: lo que se HACE sobre el cargo, agrupado (modelo josemaster). -->
  <v-menu location="bottom end" offset="4">
    <template #activator="{ props: menuProps }">
      <v-btn
        v-bind="menuProps"
        icon="mdi-dots-horizontal"
        variant="tonal"
        size="small"
        :title="t('platform.ops.menu')"
        :aria-label="t('platform.ops.menu')"
        data-testid="cargo-ops-menu-btn"
      />
    </template>
    <v-list density="compact" data-testid="cargo-ops-menu">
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
            prepend-icon="mdi-airplane"
            :title="t('platform.ops.client_cargos')"
            :disabled="!clientId"
            @click="clientCargos"
          />
          <v-list-item
            prepend-icon="mdi-receipt-text-outline"
            :title="t('platform.ops.client_invoices')"
            :disabled="!clientId"
            @click="clientInvoices"
          />

          <v-divider class="my-1" />
          <v-list-subheader>{{ t("platform.ops.flight") }}</v-list-subheader>
          <v-list-item
            prepend-icon="mdi-airplane-takeoff"
            :title="t('platform.ops.flights')"
            @click="ui.openModal('flights')"
          />
          <v-list-item
            prepend-icon="mdi-text-box-outline"
            :title="t('platform.ops.mawb')"
            @click="ui.openModal('mawb')"
          />
          <v-list-item
            prepend-icon="mdi-file-multiple-outline"
            :title="t('platform.ops.hawb')"
            @click="ui.openModal('hawb_list')"
          />
          <v-list-item
            prepend-icon="mdi-account-hard-hat-outline"
            :title="t('platform.ops.handler')"
            @click="ui.openModal('handler')"
          />
          <v-list-item
            prepend-icon="mdi-call-merge"
            :title="t('platform.ops.consolidation')"
            @click="ui.openModal('consolidation')"
          />
        </div>
        <div class="ops-col">
          <v-list-subheader>{{ t("platform.ops.documents") }}</v-list-subheader>
          <v-list-item
            prepend-icon="mdi-file-document-multiple-outline"
            :title="t('cargo.azioni.documents')"
            @click="ui.openDoc()"
          />
          <v-list-item
            prepend-icon="mdi-package-down"
            :title="t('cargo.azioni.delivery')"
            :subtitle="deliverySubtitle"
            @click="ui.openModal('delivery')"
          />

          <v-divider class="my-1" />
          <v-list-subheader>{{ t("platform.ops.economy") }}</v-list-subheader>
          <v-list-item
            prepend-icon="mdi-receipt-text-plus-outline"
            :title="t('cargo.relations.generate_invoice')"
            :href="canBill ? billUrl : undefined"
            target="_blank"
            rel="noopener"
            :disabled="!canBill"
            data-testid="cargo-bill"
          />
          <v-list-item
            prepend-icon="mdi-calculator"
            :title="t('cargo.costi.pricing_details')"
            @click="ui.openModal('pricing_breakdown')"
          />
          <v-list-item
            v-if="showPostInvoice"
            prepend-icon="mdi-receipt-text-edit-outline"
            :title="t('cargo.costi.post_invoice')"
            @click="ui.openModal('post_invoice')"
          />

          <v-divider class="my-1" />
          <v-list-subheader>{{ t("platform.ops.verify") }}</v-list-subheader>
          <v-list-item
            prepend-icon="mdi-check-decagram-outline"
            :title="t('cargo.azioni.validate_before_ldv')"
            @click="ui.openModal('validate_ldv')"
          />
          <v-list-item
            prepend-icon="mdi-history"
            :title="t('cargo.audit.title')"
            @click="ui.openAudit()"
          />

          <v-divider class="my-1" />
          <v-list-subheader>{{ t("platform.ops.fix") }}</v-list-subheader>
          <v-list-item
            prepend-icon="mdi-cancel"
            :title="t('cargo.azioni.cancel_cargo')"
            :subtitle="t('cargo.azioni.soft_delete')"
            base-color="error"
            @click="ui.openModal('cancel_cargo')"
          />
        </div>
      </div>
    </v-list>
  </v-menu>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";
import { storeToRefs } from "pinia";
import { useCargoStore } from "@cargo/stores/cargo.store";
import { useUiStore } from "@cargo/stores/ui.store";
import { useCargoBilling } from "@cargo/composables/useCargoBilling";

const { t } = useI18n();
const router = useRouter();
const ui = useUiStore();
const { canBill, billUrl, showPostInvoice } = useCargoBilling();
const { cargo } = storeToRefs(useCargoStore());

/** «✓ fecha» si el cargo ya se entregó, «No entregado» si no. */
const deliverySubtitle = computed<string>(() => {
  const d = String(cargo.value?.consegna_data ?? "");
  if (!d || d.startsWith("0000-00-00")) return t("cargo.azioni.not_delivered");
  return `✓ ${d.slice(0, 16)}`;
});

const clientId = computed<number>(() =>
  Number(
    (cargo.value as { id_cliente?: string | number } | null)?.id_cliente ?? 0,
  ),
);

function openClient(): void {
  void router.push({
    name: "anagrafica-detail",
    params: { id: String(clientId.value) },
  });
}
function clientCargos(): void {
  void router.push({
    name: "cargo-list",
    query: { id_cliente: String(clientId.value) },
  });
}
function clientInvoices(): void {
  void router.push({
    name: "invoicing",
    query: { id_anagrafica: String(clientId.value) },
  });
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
