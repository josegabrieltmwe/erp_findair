<template>
  <div class="agora-credentials-page">
    <CmSectionHeader :title="t('agora_credentials.title')" :subtitle="t('agora_credentials.subtitle')" />

    <div class="agora-body">
    <v-alert type="info" variant="tonal" density="compact" class="mb-4">
      {{ t('agora_credentials.info') }}
    </v-alert>

    <v-card class="pa-4 mb-4" variant="outlined">
      <CmAnagraficaAutocomplete
        v-model="idPartner"
        :label="t('agora_credentials.search_partner')"
        clearable
        @select="onPartnerSelect"
      />
    </v-card>

    <v-alert
      :type="idPartner ? 'warning' : 'info'"
      :icon="idPartner ? mdiAccountTie : mdiHomeOutline"
      variant="tonal"
      density="comfortable"
      class="mb-4 agora-scope"
      data-test="agora-scope"
    >
      <div class="text-subtitle-1 font-weight-bold">{{ scopeTitle }}</div>
      <div class="text-body-2">{{ idPartner ? t('agora_credentials.scope_partner_hint') : t('agora_credentials.scope_house_hint') }}</div>
    </v-alert>

    <v-card v-if="idPartner" variant="outlined" class="mb-4">
      <v-card-text class="d-flex align-center flex-wrap ga-3">
        <div class="flex-grow-1">
          <div class="text-subtitle-2">{{ t('agora_credentials.env_title') }}</div>
          <div class="text-caption">{{ t('agora_credentials.env_hint') }}</div>
        </div>
        <v-chip :color="partnerEnv === 'production' ? 'warning' : 'info'" variant="flat" size="small">
          {{ t(`agora_credentials.env_${partnerEnv}`) }}
        </v-chip>
        <v-btn
          size="small"
          :color="partnerEnv === 'production' ? undefined : 'warning'"
          variant="tonal"
          :loading="envSaving"
          @click="setPartnerEnv(partnerEnv === 'production' ? 'sandbox' : 'production')"
        >
          {{ partnerEnv === 'production' ? t('agora_credentials.env_to_sandbox') : t('agora_credentials.env_to_production') }}
        </v-btn>
      </v-card-text>
    </v-card>

    <div class="agora-grid">
      <div v-for="env in ENVIRONMENTS" :key="env">
        <v-card variant="outlined" :data-test="`agora-card-${env}`">
          <v-card-title class="d-flex align-center ga-2">
            <v-icon :icon="mdiKeyChain" />
            {{ t(`agora_credentials.env_${env}`) }}
            <v-chip v-if="rowFor(env)" size="x-small" color="success" variant="tonal">{{ t('agora_credentials.status_loaded') }}</v-chip>
            <v-chip v-else size="x-small" variant="tonal">{{ t('agora_credentials.status_missing') }}</v-chip>
          </v-card-title>
          <v-card-text>
            <template v-if="rowFor(env)">
              <div class="text-caption">{{ t('agora_credentials.client_id') }}</div>
              <div class="cm-mono mb-2">{{ rowFor(env)?.oauth_client_id || '—' }}</div>
              <div class="text-caption">{{ t('agora_credentials.secret') }}</div>
              <div class="cm-mono mb-2">{{ rowFor(env)?.oauth_client_secret ? '••••••••' : '—' }}</div>
              <div v-if="rowFor(env)?.description" class="text-caption">{{ rowFor(env)?.description }}</div>
            </template>
            <div v-else class="text-body-2">
              {{ idPartner ? t('agora_credentials.partner_uses_house') : t('agora_credentials.house_missing') }}
            </div>
            <v-alert
              v-if="testResult[env]"
              :type="testResult[env]?.ok ? 'success' : 'error'"
              variant="tonal"
              density="compact"
              class="mt-3"
            >
              {{ testResult[env]?.ok ? t('agora_credentials.test_ok') : t('agora_credentials.test_failed', { code: testResult[env]?.error_code ?? '' }) }}
            </v-alert>
          </v-card-text>
          <v-card-actions>
            <v-btn size="small" variant="text" :prepend-icon="mdiPencil" @click="openForm(env)">
              {{ rowFor(env) ? t('common.edit') : t('agora_credentials.btn_load') }}
            </v-btn>
            <v-btn
              v-if="rowFor(env)"
              size="small"
              variant="text"
              :prepend-icon="mdiCheckNetwork"
              :loading="testing === env"
              @click="runTest(env)"
            >
              {{ t('agora_credentials.btn_test') }}
            </v-btn>
            <v-spacer />
            <v-btn
              v-if="rowFor(env)"
              size="small"
              variant="text"
              color="error"
              :prepend-icon="mdiDelete"
              @click="removeRow(env)"
            >
              {{ t('common.delete') }}
            </v-btn>
          </v-card-actions>
        </v-card>
      </div>
    </div>

    <v-alert v-if="error" type="error" variant="tonal" density="compact" class="mt-2" closable @click:close="error = null">
      {{ error }}
    </v-alert>
    </div>

    <v-dialog v-model="formOpen" max-width="520" persistent>
      <v-card>
        <v-card-title class="text-wrap">{{ t('agora_credentials.dialog_title', { env: t(`agora_credentials.env_${formEnv}`) }) }}
          <div class="text-body-2 text-medium-emphasis">{{ scopeTitle }}</div>
        </v-card-title>
        <v-card-text>
          <div class="agora-form">
          <v-text-field
            v-model="form.oauth_client_id"
            :label="t('agora_credentials.client_id')"
            autocomplete="off"
            :rules="[(v) => !!v || t('common.required')]"
          />
          <v-text-field
            v-model="form.oauth_client_secret"
            :label="t('agora_credentials.secret')"
            type="password"
            autocomplete="new-password"
            :hint="editingId ? t('agora_credentials.secret_keep_hint') : ''"
            persistent-hint
            :rules="[(v) => !!v || !!editingId || t('common.required')]"
          />
          <v-text-field v-model="form.description" :label="t('agora_credentials.description')" autocomplete="off" />
          </div>
          <div class="text-caption mt-3">{{ t('agora_credentials.encrypted_hint') }}</div>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" :disabled="saving" @click="formOpen = false">{{ t('common.cancel') }}</v-btn>
          <v-btn color="primary" :loading="saving" :disabled="!formValid" @click="save">{{ t('common.save') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, watch, onMounted } from 'vue';
import { useI18n } from 'vue-i18n';
import { mdiKeyChain, mdiPencil, mdiDelete, mdiCheckNetwork, mdiAccountTie, mdiHomeOutline } from '@mdi/js';
import CmSectionHeader from '../../anagrafiche/components/CmSectionHeader.vue';
import CmAnagraficaAutocomplete from '../../listini/components/CmAnagraficaAutocomplete.vue';
import type { AnagraficaLite } from '@shared/anagrafiche/services/anagrafica.service';
import { useToastStore } from '../../anagrafiche/stores/toast.store';
import { useConfirm } from '../../anagrafiche/composables/useConfirm';
import {
  partnerCarrierEnvironmentService,
  type PartnerCarrierEnvironment,
} from '../../air_carrier_credentials/services/partnerCarrierEnvironment.service';
import { serviceCredentialsService, type ServiceCredential } from '../../service_credentials/services/serviceCredentials.service';

/**
 * Ajustes > Credenciales de transportista > Ágora. Ágora es una plataforma multimodal que solo cotiza; usa UNA
 * credencial (client id + secret) por entorno. Sin partner seleccionado se gestiona la de la casa (compartida);
 * con partner, la suya (si no tiene, se usa la de la casa) y el entorno que ve ese partner.
 * Backend: api_admin_service_credentials (courier_code 'agora', secreto cifrado en reposo) y
 * api_admin_partner_carrier_environment. Solo admin.
 */
const COURIER = 'agora';
const ENVIRONMENTS = ['sandbox', 'production'] as const;
type Env = (typeof ENVIRONMENTS)[number];

const { t } = useI18n();
const toast = useToastStore();
const confirm = useConfirm();

const idPartner = ref<number | null>(null);
const partnerName = ref('');
const scopeTitle = computed(() =>
  idPartner.value
    ? t('agora_credentials.working_partner', { name: partnerName.value || `#${idPartner.value}`, id: idPartner.value })
    : t('agora_credentials.working_house'),
);

function onPartnerSelect(opt: AnagraficaLite | null): void {
  partnerName.value = opt ? (opt.nome_breve ? `${opt.rag_soc} (${opt.nome_breve})` : opt.rag_soc) : '';
}
const rows = ref<ServiceCredential[]>([]);
const error = ref<string | null>(null);
const testing = ref<Env | null>(null);
const testResult = reactive<Partial<Record<Env, { ok: boolean; error_code: string | null }>>>({});

const partnerEnvRow = ref<PartnerCarrierEnvironment | null>(null);
const envSaving = ref(false);
const partnerEnv = computed<Env>(() => (partnerEnvRow.value?.environment === 'production' ? 'production' : 'sandbox'));

const formOpen = ref(false);
const formEnv = ref<Env>('sandbox');
const editingId = ref<number | null>(null);
const saving = ref(false);
const form = reactive({ oauth_client_id: '', oauth_client_secret: '', description: '' });
const formValid = computed(() => !!form.oauth_client_id.trim() && (!!editingId.value || !!form.oauth_client_secret.trim()));

function rowFor(env: Env): ServiceCredential | undefined {
  return rows.value.find((r) => r.environment === env);
}

async function load(): Promise<void> {
  error.value = null;
  try {
    rows.value = await serviceCredentialsService.list(
      idPartner.value ? { courier_code: COURIER, id_partner: idPartner.value } : { courier_code: COURIER, house: true },
    );
  } catch (e) {
    rows.value = [];
    error.value = e instanceof Error ? e.message : String(e);
  }
  ENVIRONMENTS.forEach((env) => delete testResult[env]);
}

async function loadPartnerEnv(): Promise<void> {
  partnerEnvRow.value = null;
  if (!idPartner.value) return;
  try {
    const list = await partnerCarrierEnvironmentService.list({ partner_id: idPartner.value, carrier_code: COURIER });
    partnerEnvRow.value = list[0] ?? null;
  } catch {
    partnerEnvRow.value = null;
  }
}

async function setPartnerEnv(next: Env): Promise<void> {
  if (!idPartner.value) return;
  envSaving.value = true;
  try {
    const payload = { partner_id: idPartner.value, carrier_code: COURIER, environment: next };
    if (partnerEnvRow.value) await partnerCarrierEnvironmentService.update({ id: partnerEnvRow.value.id, ...payload });
    else await partnerCarrierEnvironmentService.create(payload);
    toast.success(t(next === 'production' ? 'agora_credentials.env_switched_production' : 'agora_credentials.env_switched_sandbox'));
    await loadPartnerEnv();
  } catch (e) {
    toast.error(e instanceof Error ? e.message : String(e));
  } finally {
    envSaving.value = false;
  }
}

function openForm(env: Env): void {
  const row = rowFor(env);
  formEnv.value = env;
  editingId.value = row?.id ?? null;
  form.oauth_client_id = row?.oauth_client_id ?? '';
  form.oauth_client_secret = '';
  form.description = row?.description ?? '';
  formOpen.value = true;
}

async function save(): Promise<void> {
  saving.value = true;
  try {
    const base = {
      courier_code: COURIER,
      environment: formEnv.value,
      id_partner: idPartner.value ?? 0,
      oauth_client_id: form.oauth_client_id.trim(),
      description: form.description,
    };
    // Secreto vacío al editar = sin cambios (el backend lo conserva cifrado).
    const secret = form.oauth_client_secret.trim();
    const payload = secret ? { ...base, oauth_client_secret: secret } : base;
    if (editingId.value) await serviceCredentialsService.update({ id: editingId.value, ...payload });
    else await serviceCredentialsService.create(payload);
    form.oauth_client_secret = '';
    toast.success(t('agora_credentials.saved'));
    formOpen.value = false;
    await load();
  } catch (e) {
    toast.error(e instanceof Error ? e.message : String(e));
  } finally {
    saving.value = false;
  }
}

async function runTest(env: Env): Promise<void> {
  const row = rowFor(env);
  if (!row) return;
  testing.value = env;
  try {
    testResult[env] = await serviceCredentialsService.verify(row.id);
  } catch (e) {
    testResult[env] = { ok: false, error_code: e instanceof Error ? e.message : String(e) };
  } finally {
    testing.value = null;
  }
}

async function removeRow(env: Env): Promise<void> {
  const row = rowFor(env);
  if (!row) return;
  const ok = await confirm.askDanger(
    t('agora_credentials.confirm_delete_message', { env: t(`agora_credentials.env_${env}`) }),
    t('agora_credentials.confirm_delete_title'),
  );
  if (!ok) return;
  try {
    await serviceCredentialsService.remove(row.id);
    toast.success(t('agora_credentials.deleted'));
    await load();
  } catch (e) {
    toast.error(e instanceof Error ? e.message : String(e));
  }
}

watch(idPartner, (id) => {
  if (!id) partnerName.value = '';
  void load();
  void loadPartnerEnv();
});
onMounted(load);
</script>

<style scoped>
.agora-credentials-page {
  display: flex;
  flex-direction: column;
  flex: 1 1 auto;
  min-height: 0;
}
/* Cuerpo en bloque con scroll propio: los hijos no se encogen como en un contenedor flex. */
.agora-body {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
}
.agora-form {
  display: flex;
  flex-direction: column;
  gap: 20px;
}
.agora-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
  gap: 16px;
}
</style>
