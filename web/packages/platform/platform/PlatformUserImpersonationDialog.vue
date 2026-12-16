<template>
  <!--
    Diálogo para empezar a trabajar COMO un usuario concreto (solo personal TMWE real). Se elige el partner, se ve
    la lista de sus usuarios con su elegibilidad (el backend manda un código estable por cada uno que no se puede
    suplantar) y se escribe un motivo obligatorio. Dos modos: entrar al ERP como el usuario, o abrir FindAir como el usuario
    (ticket de un solo uso, en una ventana nueva; el ERP sigue siendo del administrador). Plan: api/docs/03-diseno/suplantacion_usuario/PLAN.md.
  -->
  <v-dialog :model-value="modelValue" max-width="640" persistent @update:model-value="emit('update:modelValue', $event)">
    <v-card rounded="lg" data-testid="user-impersonation-dialog">
      <v-card-title class="d-flex align-center ga-2">
        <v-icon icon="mdi-incognito" />
        {{ t('platform.user_impersonation.title') }}
      </v-card-title>
      <v-card-text>
        <v-btn-toggle v-model="mode" mandatory density="comfortable" divided color="primary" class="mb-3" data-testid="user-impersonation-mode">
          <v-btn value="erp" size="small">{{ t('platform.user_impersonation.mode_erp') }}</v-btn>
          <v-btn value="findair" size="small">{{ t('platform.user_impersonation.mode_findair') }}</v-btn>
        </v-btn-toggle>
        <p class="text-body-2 mb-4">{{ t(mode === 'erp' ? 'platform.user_impersonation.intro' : 'platform.user_impersonation.findair_intro') }}</p>

        <v-autocomplete
          :model-value="partnerId"
          :items="partners"
          item-title="rag_soc"
          item-value="id"
          :label="t('platform.user_impersonation.partner')"
          :loading="loadingPartners"
          density="comfortable"
          variant="outlined"
          hide-details
          class="mb-3"
          @update:model-value="onPickPartner"
        />

        <v-text-field
          v-if="partnerId !== null"
          :model-value="query"
          :label="t('platform.user_impersonation.search_user')"
          density="comfortable"
          variant="outlined"
          hide-details
          clearable
          class="mb-2"
          @update:model-value="onQuery"
        />

        <v-progress-linear v-if="loadingUsers" indeterminate class="mb-2" />
        <p v-else-if="partnerId !== null && users.length === 0" class="text-body-2 text-medium-emphasis">
          {{ loadFailed ? t('platform.user_impersonation.load_failed') : t('platform.user_impersonation.no_users') }}
        </p>

        <v-list v-if="users.length" density="compact" max-height="240" class="pui-list" lines="two">
          <v-list-item
            v-for="u in users"
            :key="u.id"
            :disabled="!selectable(u)"
            :active="u.id === userId"
            :title="u.name || u.login"
            :subtitle="[u.login, u.email].filter(Boolean).join(' · ')"
            @click="selectable(u) && (userId = u.id)"
          >
            <template #append>
              <v-chip size="x-small" :color="selectable(u) ? 'success' : undefined" variant="tonal">
                {{ selectable(u) ? t('platform.user_impersonation.chip_ok') : t('platform.user_impersonation.' + chipReasonKey(u)) }}
              </v-chip>
            </template>
          </v-list-item>
        </v-list>

        <template v-if="mode === 'findair' && userId !== null">
          <v-progress-linear v-if="loadingClients" indeterminate class="mt-3" />
          <p v-else-if="findairClients.length === 0" class="text-body-2 text-medium-emphasis mt-3" data-testid="user-impersonation-no-clients">
            {{ clientsFailed ? t('platform.user_impersonation.findair_clients_failed') : t('platform.user_impersonation.findair_no_clients') }}
          </p>
          <v-select
            v-else
            v-model="clientId"
            :items="findairClients"
            item-title="name"
            item-value="id"
            :label="t('platform.user_impersonation.findair_client')"
            density="comfortable"
            variant="outlined"
            hide-details
            class="mt-3"
            data-testid="user-impersonation-client"
          />
        </template>

        <v-textarea
          v-model="reason"
          :label="t('platform.user_impersonation.reason')"
          :hint="t('platform.user_impersonation.reason_hint')"
          :counter="500"
          :rules="[reasonRule]"
          persistent-hint
          rows="2"
          auto-grow
          variant="outlined"
          class="mt-3"
          maxlength="500"
        />
        <p v-if="error" class="text-error text-body-2 mt-2" role="alert">{{ error }}</p>
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn variant="text" :disabled="starting" @click="close">{{ t('platform.user_impersonation.cancel') }}</v-btn>
        <v-btn color="error" variant="flat" :loading="starting" :disabled="!canStart" data-testid="user-impersonation-start" @click="onStart">
          {{ t(mode === 'erp' ? 'platform.user_impersonation.start' : 'platform.user_impersonation.findair_open') }}
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import {
  ineligibleKey,
  listEligibleUsers,
  listFindairClients,
  listPartners,
  openFindairWithTicket,
  requestFindairTicket,
  startUserImpersonation,
  type EligibleUser,
  type FindairClient,
  type ImpersonablePartner,
} from './userImpersonationApi';

const props = defineProps<{ modelValue: boolean }>();
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>();

const { t } = useI18n();

const partners = ref<ImpersonablePartner[]>([]);
const loadingPartners = ref(false);
const partnerId = ref<number | null>(null);
const users = ref<EligibleUser[]>([]);
const loadingUsers = ref(false);
const loadFailed = ref(false);
const query = ref('');
const userId = ref<number | null>(null);
const reason = ref('');
const mode = ref<'erp' | 'findair'>('erp');
const findairClients = ref<FindairClient[]>([]);
const clientId = ref<number | null>(null);
const loadingClients = ref(false);
const clientsFailed = ref(false);
const starting = ref(false);
const error = ref('');

let debounce: number | undefined;
let aborter: AbortController | null = null;

const reasonLength = computed(() => reason.value.trim().length);
const reasonOk = computed(() => reasonLength.value >= 10 && reasonLength.value <= 500);
const canStart = computed(() => {
  if (userId.value === null || !reasonOk.value || starting.value) return false;
  return mode.value === 'erp' ? true : clientId.value !== null && findairClients.value.some((c) => c.id === clientId.value);
});

/** En el modo ERP vale la elegibilidad del backend (exige acceso al ERP). En FindAir no se exige: solo se excluye al personal de TMWE y a lo que no existe o eres tú. */
function selectable(u: EligibleUser): boolean {
  if (mode.value === 'erp') return u.eligible;
  return partnerId.value !== 1 && u.reason !== 'target_not_found' && u.reason !== 'target_is_self';
}

function chipReasonKey(u: EligibleUser): string {
  if (mode.value === 'findair' && partnerId.value === 1) return 'reason_target_is_tmwe_staff';
  return ineligibleKey(u.reason);
}
const reasonRule = (): true | string => (reasonLength.value >= 10 && reasonLength.value <= 500) || t('platform.user_impersonation.err_reason');

async function loadUsers(): Promise<void> {
  if (partnerId.value === null) return;
  aborter?.abort();
  aborter = new AbortController();
  loadingUsers.value = true;
  loadFailed.value = false;
  try {
    users.value = await listEligibleUsers(partnerId.value, query.value ?? '', aborter.signal);
    if (userId.value !== null && !users.value.some((u) => u.id === userId.value && selectable(u))) userId.value = null;
  } catch (e) {
    if ((e as Error).name === 'AbortError') return;
    users.value = [];
    loadFailed.value = true;
  } finally {
    loadingUsers.value = false;
  }
}

function onPickPartner(id: number | null): void {
  partnerId.value = id;
  userId.value = null;
  query.value = '';
  users.value = [];
  void loadUsers();
}

function onQuery(value: string | null): void {
  query.value = value ?? '';
  window.clearTimeout(debounce);
  debounce = window.setTimeout(() => void loadUsers(), 300);
}

async function loadClients(): Promise<void> {
  findairClients.value = [];
  clientId.value = null;
  clientsFailed.value = false;
  if (mode.value !== 'findair' || userId.value === null) return;
  loadingClients.value = true;
  const forUser = userId.value;
  try {
    const clients = await listFindairClients(forUser);
    if (userId.value !== forUser) return; // se eligió otro usuario mientras tanto
    findairClients.value = clients;
    if (clients.length === 1) clientId.value = clients[0]?.id ?? null;
  } catch {
    if (userId.value === forUser) clientsFailed.value = true;
  } finally {
    loadingClients.value = false;
  }
}

async function onOpenFindair(): Promise<void> {
  if (!canStart.value || userId.value === null || clientId.value === null) return;
  starting.value = true;
  error.value = '';
  const result = await requestFindairTicket(userId.value, clientId.value, reason.value.trim());
  if (!result.ok) {
    starting.value = false;
    error.value = t(`platform.user_impersonation.${result.key}`);
    return;
  }
  // El ticket vive 60 s y se usa una vez: se entrega a FindAir con un POST en una ventana nueva y no se conserva.
  const opened = openFindairWithTicket(result.entry_url, result.ticket);
  starting.value = false;
  if (!opened) {
    error.value = t('platform.user_impersonation.err_findair_url');
    return;
  }
  close();
}

async function onStart(): Promise<void> {
  if (mode.value === 'findair') {
    await onOpenFindair();
    return;
  }
  if (!canStart.value || userId.value === null) return;
  starting.value = true;
  error.value = '';
  const result = await startUserImpersonation(userId.value, reason.value.trim());
  if (result.ok) {
    // Recarga completa: la SPA entera arranca con la identidad (y los permisos) del usuario suplantado.
    window.location.reload();
    return;
  }
  starting.value = false;
  error.value = t(`platform.user_impersonation.${result.key}`);
}

function close(): void {
  aborter?.abort();
  emit('update:modelValue', false);
}

watch([userId, mode], () => void loadClients());
watch(mode, () => {
  // Al cambiar de modo la elegibilidad cambia: se recarga la lista y se descarta lo elegido.
  userId.value = null;
  void loadUsers();
});

watch(
  () => props.modelValue,
  async (open) => {
    if (!open) return;
    partnerId.value = null;
    users.value = [];
    userId.value = null;
    mode.value = 'erp';
    findairClients.value = [];
    clientId.value = null;
    reason.value = '';
    query.value = '';
    error.value = '';
    if (partners.value.length === 0) {
      loadingPartners.value = true;
      try {
        partners.value = await listPartners();
      } finally {
        loadingPartners.value = false;
      }
    }
  },
);
</script>

<style scoped lang="scss">
.pui-list {
  border: 1px solid rgba(var(--v-border-color), 0.2);
  border-radius: 8px;
  overflow-y: auto;
}
</style>
