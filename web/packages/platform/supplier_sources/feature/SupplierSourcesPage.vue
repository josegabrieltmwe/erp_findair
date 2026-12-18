<template>
  <div class="supplier-sources-page">
    <CmSectionHeader :title="t('supplier_sources.title')" :subtitle="t('supplier_sources.subtitle')" />
    <div class="ss-body">
      <v-alert type="info" variant="tonal" density="compact" class="mb-4">{{ t('supplier_sources.info') }}</v-alert>
      <v-alert v-if="error" type="error" variant="tonal" density="compact" class="mb-4" closable @click:close="error = null">{{ error }}</v-alert>

      <div class="ss-grid">
        <v-card
          v-for="s in sources"
          :key="s.code"
          variant="outlined"
          :data-test="`source-${s.code}`"
          :class="{ 'ss-selected': selected?.code === s.code }"
        >
          <v-card-title class="d-flex align-center ga-2 text-wrap">
            {{ s.supplier_name || s.code }}
            <v-chip size="x-small" :color="s.enabled ? 'success' : undefined" variant="tonal" data-test="source-state">
              {{ s.enabled ? t('supplier_sources.enabled') : t('supplier_sources.disabled') }}
            </v-chip>
          </v-card-title>
          <v-card-text>
            <div class="text-caption">{{ t('supplier_sources.flag') }}</div>
            <div class="cm-mono mb-2">{{ s.flag }}</div>
            <v-chip size="x-small" variant="tonal" class="mr-1">
              {{ s.capabilities.quote_only ? t('supplier_sources.quote_only') : t('supplier_sources.bookable') }}
            </v-chip>
            <v-chip size="x-small" variant="tonal">{{ t('supplier_sources.services_count', { n: s.services_total }) }}</v-chip>
            <div class="text-caption mt-2">{{ t('supplier_sources.flag_hint') }}</div>
          </v-card-text>
          <v-card-actions>
            <v-btn size="small" variant="text" @click="select(s.code)">{{ t('supplier_sources.btn_services') }}</v-btn>
            <v-btn v-if="s.code === 'agora'" size="small" variant="text" :to="{ name: 'settings-agora-credentials' }">
              {{ t('supplier_sources.btn_credentials') }}
            </v-btn>
          </v-card-actions>
        </v-card>
        <div v-if="!sources.length && !loading" class="text-body-2">{{ t('supplier_sources.empty') }}</div>
      </div>

      <v-card v-if="selected" variant="outlined" class="mt-4" data-test="services-panel">
        <v-card-title>{{ t('supplier_sources.services_of', { name: selected.supplier_name || selected.code }) }}</v-card-title>
        <v-card-text>
          <div class="d-flex ga-3 align-center flex-wrap mb-3">
            <v-text-field v-model.number="newServiceId" type="number" density="compact" hide-details style="max-width: 220px" :label="t('supplier_sources.service_id')" />
            <v-text-field v-model="newVariant" density="compact" hide-details style="max-width: 200px" :label="t('supplier_sources.variant')" />
            <v-btn color="primary" size="small" :disabled="!newServiceId" :loading="busy" data-test="assign" @click="assign">{{ t('supplier_sources.btn_assign') }}</v-btn>
          </div>
          <v-table density="compact" data-test="services-table">
            <thead>
              <tr>
                <th>ID</th><th>{{ t('supplier_sources.service') }}</th><th>{{ t('supplier_sources.variant') }}</th><th>{{ t('supplier_sources.listino') }}</th><th />
              </tr>
            </thead>
            <tbody>
              <tr v-for="r in selected.services ?? []" :key="r.id_servizio_fornitore">
                <td>{{ r.id_servizio_fornitore }}</td>
                <td>{{ r.descr || '—' }}</td>
                <td>{{ r.variant || '—' }}</td>
                <td>
                  <v-chip v-if="r.provisioning.api" size="x-small" color="success" variant="tonal">{{ t('supplier_sources.provisioned') }}</v-chip>
                  <v-chip v-else size="x-small" variant="tonal">{{ t('supplier_sources.not_provisioned') }}</v-chip>
                </td>
                <td class="text-right">
                  <v-btn v-if="!r.provisioning.api" size="x-small" variant="text" :data-test="`prov-${r.id_servizio_fornitore}`" @click="openProvision(r)">
                    {{ t('supplier_sources.btn_provision') }}
                  </v-btn>
                  <v-btn size="x-small" variant="text" color="error" @click="unassign(r)">{{ t('supplier_sources.btn_unassign') }}</v-btn>
                </td>
              </tr>
            </tbody>
          </v-table>
          <div v-if="!(selected.services ?? []).length" class="text-body-2 mt-2">{{ t('supplier_sources.no_services') }}</div>
        </v-card-text>
      </v-card>
    </div>

    <v-dialog v-model="provOpen" max-width="460" persistent>
      <v-card>
        <v-card-title>{{ t('supplier_sources.provision_title') }}</v-card-title>
        <v-card-text>
          <div class="text-body-2 mb-3">{{ t('supplier_sources.provision_hint') }}</div>
          <v-text-field v-model.number="ownServiceId" type="number" :label="t('supplier_sources.own_service_id')" class="mb-3" data-test="own-service" />
          <v-text-field v-model="currency" :label="t('supplier_sources.currency')" maxlength="3" />
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" :disabled="busy" @click="provOpen = false">{{ t('common.cancel') }}</v-btn>
          <v-btn color="primary" :loading="busy" :disabled="!ownServiceId || currency.length !== 3" data-test="provision-confirm" @click="provision">
            {{ t('supplier_sources.btn_provision') }}
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { useI18n } from 'vue-i18n';
import CmSectionHeader from '../../anagrafiche/components/CmSectionHeader.vue';
import { useToastStore } from '../../anagrafiche/stores/toast.store';
import { useConfirm } from '../../anagrafiche/composables/useConfirm';
import { supplierSourcesService, type SupplierSource, type SupplierServiceRow } from '../services/supplierSources.service';

/**
 * Ajustes > Proveedores por API. Lista las fuentes de coste por API registradas (Forward Air, Ágora...), muestra si
 * están encendidas (el interruptor es una variable de entorno del servidor: aquí solo se ve), y permite asignarles
 * servicios de proveedor y aprovisionar su listino (cabecera F + pack marcado «precio por API»). Solo admin.
 */
const { t } = useI18n();
const toast = useToastStore();
const confirm = useConfirm();

const sources = ref<SupplierSource[]>([]);
const selected = ref<SupplierSource | null>(null);
const loading = ref(false);
const busy = ref(false);
const error = ref<string | null>(null);

const newServiceId = ref<number | null>(null);
const newVariant = ref('');

const provOpen = ref(false);
const provRow = ref<SupplierServiceRow | null>(null);
const ownServiceId = ref<number | null>(null);
const currency = ref('USD');

const msg = (e: unknown): string => (e instanceof Error ? e.message : String(e));

async function load(): Promise<void> {
  loading.value = true;
  error.value = null;
  try {
    sources.value = await supplierSourcesService.list();
  } catch (e) {
    sources.value = [];
    error.value = msg(e);
  } finally {
    loading.value = false;
  }
}

async function select(code: string): Promise<void> {
  try {
    selected.value = await supplierSourcesService.get(code);
  } catch (e) {
    toast.error(msg(e));
  }
}

async function reload(): Promise<void> {
  const code = selected.value?.code;
  await load();
  if (code) await select(code);
}

async function assign(): Promise<void> {
  if (!selected.value || !newServiceId.value) return;
  busy.value = true;
  try {
    await supplierSourcesService.assign(selected.value.code, newServiceId.value, newVariant.value.trim() || null);
    toast.success(t('supplier_sources.assigned'));
    newServiceId.value = null;
    newVariant.value = '';
    await reload();
  } catch (e) {
    toast.error(msg(e));
  } finally {
    busy.value = false;
  }
}

async function unassign(r: SupplierServiceRow): Promise<void> {
  if (!selected.value) return;
  const ok = await confirm.askDanger(
    t('supplier_sources.confirm_unassign_message', { id: r.id_servizio_fornitore }),
    t('supplier_sources.confirm_unassign_title'),
  );
  if (!ok) return;
  try {
    await supplierSourcesService.unassign(r.id_servizio_fornitore);
    toast.success(t('supplier_sources.unassigned'));
    await reload();
  } catch (e) {
    toast.error(msg(e));
  }
}

function openProvision(r: SupplierServiceRow): void {
  provRow.value = r;
  ownServiceId.value = r.provisioning.own_service_id || null;
  provOpen.value = true;
}

async function provision(): Promise<void> {
  if (!selected.value || !provRow.value || !ownServiceId.value) return;
  busy.value = true;
  try {
    await supplierSourcesService.provision(selected.value.code, provRow.value.id_servizio_fornitore, ownServiceId.value, currency.value.toUpperCase());
    toast.success(t('supplier_sources.provisioned_ok'));
    provOpen.value = false;
    await reload();
  } catch (e) {
    toast.error(msg(e));
  } finally {
    busy.value = false;
  }
}

onMounted(load);
</script>

<style scoped>
.supplier-sources-page { display: flex; flex-direction: column; flex: 1 1 auto; min-height: 0; }
.ss-body { flex: 1 1 auto; min-height: 0; overflow-y: auto; }
.ss-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 16px; }
.ss-selected { border-color: rgb(var(--v-theme-primary)); }
</style>
