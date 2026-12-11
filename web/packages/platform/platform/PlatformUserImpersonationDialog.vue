<template>
  <!--
    Diálogo para empezar a trabajar COMO un usuario concreto (solo personal TMWE real). Se elige el partner, se ve
    la lista de sus usuarios con su elegibilidad (el backend manda un código estable por cada uno que no se puede
    suplantar) y se escribe un motivo obligatorio. Plan: api/docs/03-diseno/suplantacion_usuario/PLAN.md.
  -->
  <v-dialog :model-value="modelValue" max-width="640" persistent @update:model-value="emit('update:modelValue', $event)">
    <v-card rounded="lg" data-testid="user-impersonation-dialog">
      <v-card-title class="d-flex align-center ga-2">
        <v-icon icon="mdi-incognito" />
        {{ t('platform.user_impersonation.title') }}
      </v-card-title>
      <v-card-text>
        <p class="text-body-2 mb-4">{{ t('platform.user_impersonation.intro') }}</p>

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
            :disabled="!u.eligible"
            :active="u.id === userId"
            :title="u.name || u.login"
            :subtitle="[u.login, u.email].filter(Boolean).join(' · ')"
            @click="u.eligible && (userId = u.id)"
          >
            <template #append>
              <v-chip size="x-small" :color="u.eligible ? 'success' : undefined" variant="tonal">
                {{ u.eligible ? t('platform.user_impersonation.chip_ok') : t('platform.user_impersonation.' + ineligibleKey(u.reason)) }}
              </v-chip>
            </template>
          </v-list-item>
        </v-list>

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
          {{ t('platform.user_impersonation.start') }}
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
  listPartners,
  startUserImpersonation,
  type EligibleUser,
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
const starting = ref(false);
const error = ref('');

let debounce: number | undefined;
let aborter: AbortController | null = null;

const reasonLength = computed(() => reason.value.trim().length);
const canStart = computed(() => userId.value !== null && reasonLength.value >= 10 && reasonLength.value <= 500 && !starting.value);
const reasonRule = (): true | string => (reasonLength.value >= 10 && reasonLength.value <= 500) || t('platform.user_impersonation.err_reason');

async function loadUsers(): Promise<void> {
  if (partnerId.value === null) return;
  aborter?.abort();
  aborter = new AbortController();
  loadingUsers.value = true;
  loadFailed.value = false;
  try {
    users.value = await listEligibleUsers(partnerId.value, query.value ?? '', aborter.signal);
    if (userId.value !== null && !users.value.some((u) => u.id === userId.value && u.eligible)) userId.value = null;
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

async function onStart(): Promise<void> {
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

watch(
  () => props.modelValue,
  async (open) => {
    if (!open) return;
    partnerId.value = null;
    users.value = [];
    userId.value = null;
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
