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

    <div class="agora-grid">
      <div>
        <v-card variant="outlined" data-test="agora-card-production">
          <v-card-title class="d-flex align-center ga-2">
            <v-icon :icon="mdiKeyChain" />
            {{ t('agora_credentials.env_production') }}
            <v-chip v-if="row" size="x-small" color="success" variant="tonal">{{ t('agora_credentials.status_loaded') }}</v-chip>
            <v-chip v-else size="x-small" variant="tonal">{{ t('agora_credentials.status_missing') }}</v-chip>
          </v-card-title>
          <v-card-text>
            <template v-if="row">
              <div class="text-caption">{{ t('agora_credentials.client_id') }}</div>
              <div class="cm-mono mb-2">{{ row?.oauth_client_id || '—' }}</div>
              <div class="text-caption">{{ t('agora_credentials.secret') }}</div>
              <div class="cm-mono mb-2">{{ row?.oauth_client_secret ? '••••••••' : '—' }}</div>
              <div v-if="row?.description" class="text-caption">{{ row?.description }}</div>
            </template>
            <div v-else class="text-body-2">
              {{ idPartner ? t('agora_credentials.partner_uses_house') : t('agora_credentials.house_missing') }}
            </div>
            <v-alert
              v-if="testResult"
              :type="testResult?.ok ? 'success' : 'error'"
              variant="tonal"
              density="compact"
              class="mt-3"
            >
              {{ testResult?.ok ? t('agora_credentials.test_ok') : t('agora_credentials.test_failed', { code: testResult?.error_code ?? '' }) }}
            </v-alert>
          </v-card-text>
          <v-card-actions>
            <v-btn size="small" variant="text" :prepend-icon="mdiPencil" @click="openForm()">
              {{ row ? t('common.edit') : t('agora_credentials.btn_load') }}
            </v-btn>
            <v-btn
              v-if="row"
              size="small"
              variant="text"
              :prepend-icon="mdiCheckNetwork"
              :loading="testing"
              @click="runTest()"
            >
              {{ t('agora_credentials.btn_test') }}
            </v-btn>
            <v-spacer />
            <v-btn
              v-if="row"
              size="small"
              variant="text"
              color="error"
              :prepend-icon="mdiDelete"
              @click="removeRow()"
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
        <v-card-title class="text-wrap">{{ t('agora_credentials.dialog_title', { env: t('agora_credentials.env_production') }) }}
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
import { serviceCredentialsService, type ServiceCredential } from '../../service_credentials/services/serviceCredentials.service';

/**
 * Ajustes > Credenciales de transportista > Ágora. Ágora es una plataforma multimodal que solo cotiza; usa UNA
 * credencial (client id + secret), la de producción (no hay entorno de pruebas). Sin partner seleccionado se gestiona la de la casa (compartida);
 * con partner, la suya (si no tiene, se usa la de la casa).
 * Backend: api_admin_service_credentials (courier_code 'agora', secreto cifrado en reposo). Solo admin.
 */
const COURIER = 'agora';
const ENVIRONMENT = 'production'; // Ágora tiene un único juego de credenciales: el de producción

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
const testing = ref(false);
const testResult = ref<{ ok: boolean; error_code: string | null } | null>(null);

const formOpen = ref(false);
const editingId = ref<number | null>(null);
const saving = ref(false);
const form = reactive({ oauth_client_id: '', oauth_client_secret: '', description: '' });
const formValid = computed(() => !!form.oauth_client_id.trim() && (!!editingId.value || !!form.oauth_client_secret.trim()));

// Las filas de pruebas que pudieran quedar de antes se ignoran: el backend solo usa producción.
const row = computed<ServiceCredential | undefined>(() => rows.value.find((r) => r.environment === ENVIRONMENT));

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
  testResult.value = null;
}

function openForm(): void {
  editingId.value = row.value?.id ?? null;
  form.oauth_client_id = row.value?.oauth_client_id ?? '';
  form.oauth_client_secret = '';
  form.description = row.value?.description ?? '';
  formOpen.value = true;
}

async function save(): Promise<void> {
  saving.value = true;
  try {
    const base = {
      courier_code: COURIER,
      environment: ENVIRONMENT,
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

async function runTest(): Promise<void> {
  if (!row.value) return;
  testing.value = true;
  try {
    testResult.value = await serviceCredentialsService.verify(row.value.id);
  } catch (e) {
    testResult.value = { ok: false, error_code: e instanceof Error ? e.message : String(e) };
  } finally {
    testing.value = false;
  }
}

async function removeRow(): Promise<void> {
  if (!row.value) return;
  const ok = await confirm.askDanger(
    t('agora_credentials.confirm_delete_message', { env: t('agora_credentials.env_production') }),
    t('agora_credentials.confirm_delete_title'),
  );
  if (!ok) return;
  try {
    await serviceCredentialsService.remove(row.value.id);
    toast.success(t('agora_credentials.deleted'));
    await load();
  } catch (e) {
    toast.error(e instanceof Error ? e.message : String(e));
  }
}

watch(idPartner, (id) => {
  if (!id) partnerName.value = '';
  void load();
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
