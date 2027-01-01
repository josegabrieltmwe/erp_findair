<template>
  <!--
    Relaciones en UNA fila de chips (antes tres bloques apilados de ~220 px): el caso CRM, las facturas y, solo si existen,
    las retenciones en almacén. «Generar factura» no se repite aquí: está en el menú ⋯ de la cabecera (sección Economía).
  -->
  <section class="card-tmwe rel" data-testid="cargo-relations">
    <v-icon icon="mdi-link-variant" size="16" class="rel-ico" />
    <span class="rel-title">{{ t("cargo.relations.title") }}</span>
    <v-skeleton-loader v-if="loading" type="chip" class="rel-skel" />
    <template v-else-if="data">
      <v-chip
        v-if="data.crm && data.crm_allowed !== false"
        size="small"
        variant="tonal"
        color="primary"
        prepend-icon="mdi-account-cog-outline"
        data-testid="crm-open"
        @click="openCrm(data.crm.id)"
      >
        {{ t("cargo.relations.crm") }} ·
        {{ crmStatusLabel(data.crm.stato_pratica) }}
        <span v-if="crmItems.length > 1" class="ms-1"
          >({{ crmItems.length }})</span
        >
      </v-chip>
      <!-- Sin pratica: crear (find-or-create, paridad legacy). -->
      <v-chip
        v-else-if="data.crm_allowed !== false"
        size="small"
        variant="outlined"
        color="primary"
        :prepend-icon="
          crmBusy ? 'mdi-loading mdi-spin' : 'mdi-plus-circle-outline'
        "
        :disabled="crmBusy"
        data-testid="crm-create"
        @click="createCrm"
      >
        {{ t("cargo.relations.crm") }} · {{ t("cargo.relations.create_crm") }}
      </v-chip>
      <span v-else class="rel-unavailable" data-testid="crm-unavailable">
        <v-icon icon="mdi-information-outline" size="14" />
        {{ t("crm.context.unavailable_cargo") }}
      </span>

      <!-- Facturas: con alguna, un menú con sus enlaces; sin ninguna, un chip apagado con el 0. -->
      <v-menu v-if="data.fatture.length" location="bottom start">
        <template #activator="{ props: menuProps }">
          <v-chip
            v-bind="menuProps"
            size="small"
            variant="tonal"
            prepend-icon="mdi-file-document-outline"
            append-icon="mdi-chevron-down"
            data-testid="rel-invoices"
          >
            {{ t("cargo.relations.fatture") }} · {{ data.fatture.length }}
          </v-chip>
        </template>
        <v-list density="compact" min-width="240">
          <v-list-item
            v-for="f in data.fatture"
            :key="`${f.kind}-${f.id}`"
            :href="f.legacy_url"
            target="_blank"
            rel="noopener"
            :title="fatturaLabel(f)"
          />
        </v-list>
      </v-menu>
      <v-chip
        v-else
        size="small"
        variant="outlined"
        prepend-icon="mdi-file-document-outline"
        class="rel-off"
        data-testid="rel-invoices"
      >
        {{ t("cargo.relations.fatture") }} · 0
      </v-chip>

      <!-- Las giacenze (retenciones en almacén) son un concepto COURIER; no hay giacenze de cargo aéreo (0 en BD).
           Solo se muestran si por algún motivo existiesen. -->
      <v-menu v-if="data.giacenze.length" location="bottom start">
        <template #activator="{ props: menuProps }">
          <v-chip
            v-bind="menuProps"
            size="small"
            variant="tonal"
            prepend-icon="mdi-warehouse"
            append-icon="mdi-chevron-down"
            data-testid="rel-stock"
          >
            {{ t("cargo.relations.giacenze") }} · {{ data.giacenze.length }}
          </v-chip>
        </template>
        <v-list density="compact" min-width="200">
          <v-list-item
            v-for="g in data.giacenze"
            :key="g.id"
            :href="g.legacy_url"
            target="_blank"
            rel="noopener"
            :title="`${g.code || t('cargo.relations.giac_item', { id: g.id })}${g.quantity > 0 ? ` (${g.quantity})` : ''}`"
          />
        </v-list>
      </v-menu>
    </template>
  </section>
  <CrmContextDialog
    v-if="data"
    ref="crmDialog"
    v-model="crmDialogOpen"
    entity-kind="cargo"
    :shipment-id="Number(id ?? 0)"
    :items="crmItems"
    :initial-id="crmInitialId"
    @changed="load"
  />
</template>

<script setup lang="ts">
import { useI18n } from "vue-i18n";
import { formatAmount } from "@shared/utils/format";
import { ref, computed, onMounted, watch } from "vue";
import { storeToRefs } from "pinia";
import { useCargoStore } from "@cargo/stores/cargo.store";
import { useToastStore } from "@cargo/stores/toast.store";
import {
  cargoRelationsService,
  type CargoRelations,
} from "@cargo/services/cargo_pricing.service";
import { crmService } from "@/modules/crm/services/crm.service";
import CrmContextDialog, {
  type CrmContextItem,
  type CrmContextDialogHandle,
} from "@/modules/crm/components/CrmContextDialog.vue";
import type { CrmPratica } from "@/modules/crm/types";

const { t, locale } = useI18n();

const toasts = useToastStore();
const cargo = useCargoStore();
const { id } = storeToRefs(cargo);
const data = ref<CargoRelations | null>(null);
const loading = ref(false);
const crmDialogOpen = ref(false);
const crmDialog = ref<CrmContextDialogHandle | null>(null);
const crmInitialId = ref<number | null>(null);
const crmItems = computed<CrmContextItem[]>(() => {
  if (data.value?.crm_allowed === false) return [];
  return data.value?.crms?.length
    ? data.value.crms
    : data.value?.crm
      ? [data.value.crm]
      : [];
});

function crmStatusLabel(status: string): string {
  return status === "A" || status === "C" || status === "L"
    ? t(`crm.stato.${status}`)
    : status || "—";
}

async function openCrm(crmId?: number, seed: CrmPratica | null = null) {
  if (data.value?.crm_allowed === false) return null;
  const nextId = crmId ?? crmItems.value[0]?.id ?? null;
  crmInitialId.value = nextId;
  if (!nextId) return null;
  if (crmDialog.value) return crmDialog.value.open(nextId, seed);
  crmDialogOpen.value = true;
  return null;
}

// ── Crear pratica CRM desde el cargo (find-or-create, paridad legacy
//    spedyc_form.php botón crm). El CRM soporta cargo (id_spedizione LIKE '5%').
//    Las giacenze NO aplican al cargo (concepto courier). ──────
const crmBusy = ref(false);

async function createCrm(): Promise<void> {
  const sid = Number(id.value ?? 0);
  if (!sid || crmBusy.value || data.value?.crm_allowed === false) return;
  crmBusy.value = true;
  let caseResolved = false;
  let wasCreated = false;
  try {
    const pratica = await crmService.createFromShipment(sid);
    caseResolved = true;
    wasCreated = pratica.created === true;
    const refreshRelations = load().then(
      () => true,
      () => false,
    );
    const result = await openCrm(pratica.id, pratica);
    await refreshRelations;
    if (result?.state === "ready") {
      toasts.push(
        "success",
        t(wasCreated ? "crm.context.created" : "crm.context.existing_opened"),
      );
    } else if (result?.state === "partial") {
      toasts.push(
        "warning",
        t(
          wasCreated
            ? "crm.context.created_partial"
            : "crm.context.existing_partial",
        ),
      );
    } else {
      toasts.push(
        "warning",
        t(
          wasCreated
            ? "crm.context.created_open_error"
            : "crm.context.existing_open_error",
        ),
      );
    }
  } catch {
    toasts.push(
      caseResolved ? "warning" : "error",
      t(
        caseResolved
          ? wasCreated
            ? "crm.context.created_open_error"
            : "crm.context.existing_open_error"
          : "cargo.relations.crm_create_failed",
      ),
    );
  } finally {
    crmBusy.value = false;
  }
}

// Etiqueta legible de una factura (paridad con el card courier). El backend
// enriquece kind/numero/importo; se cae al id cuando no viene enriquecido.
type FatturaPointer = CargoRelations["fatture"][number];
const FATT_KIND_KEY: Record<string, string> = {
  FATT_A1: "cargo.relations.fatt_client",
  FATT_A2: "cargo.relations.fatt_client_post",
  FATT_P: "cargo.relations.fatt_supplier",
};
function fatturaLabel(f: FatturaPointer): string {
  const kind = FATT_KIND_KEY[f.kind] ? t(FATT_KIND_KEY[f.kind]) : f.kind;
  const num = f.number && f.number !== "0" ? ` n.${f.number}` : ` #${f.id}`;
  const amt =
    f.amount != null ? ` · ${formatAmount(f.amount, "EUR", locale.value)}` : "";
  return `${kind}${num}${amt}`;
}

async function load(): Promise<void> {
  if (!id.value) return;
  loading.value = true;
  try {
    data.value = await cargoRelationsService.get(Number(id.value));
  } finally {
    loading.value = false;
  }
}
onMounted(load);
watch(id, load);
</script>

<style scoped>
.rel {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 8px;
  padding-top: 8px;
  padding-bottom: 8px;
}
.rel-ico {
  opacity: 0.6;
}
.rel-title {
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: rgb(var(--v-theme-on-surface-variant));
  margin-right: 4px;
}
.rel-off {
  opacity: 0.6;
}
.rel-skel {
  min-width: 90px;
}
.rel-unavailable {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: rgba(var(--v-theme-on-surface), 0.55);
  font-size: 12px;
}
</style>
