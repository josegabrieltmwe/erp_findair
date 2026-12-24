<template>
  <div>
    <v-alert v-if="unavailable" type="info" variant="tonal" data-testid="comm-policy-unavailable">
      {{ t('comm_policy.unavailable') }}
    </v-alert>
    <v-alert v-else-if="loadError" type="error" variant="tonal">{{ loadError }}</v-alert>

    <template v-else>
      <v-alert v-if="!commsEnabled && !dirty" type="warning" variant="tonal" class="mb-4" data-testid="comm-policy-banner-off">
        {{ t('comm_policy.banner_off') }}
      </v-alert>
      <v-alert v-else-if="policy?.redirectActive && !dirty" type="info" variant="tonal" class="mb-4" data-testid="comm-policy-banner-redirect">
        {{ bannerRedirect }}
      </v-alert>

      <v-card variant="outlined" class="pa-4 mb-4">
        <div class="text-subtitle-1 mb-1">{{ t('comm_policy.title') }}</div>
        <div class="text-body-2 cm-cell-hint mb-2">{{ t('comm_policy.hint') }}</div>
        <v-switch
          v-model="commsEnabled"
          color="primary"
          hide-details
          :disabled="busy || loading"
          :label="`${t('comm_policy.enabled')}: ${commsEnabled ? t('comm_policy.state_on') : t('comm_policy.state_off')}`"
          data-testid="comm-policy-enabled"
        />
      </v-card>

      <v-card variant="outlined" class="pa-4 mb-4">
        <div class="text-subtitle-1 mb-1">{{ t('comm_policy.redirect_title') }}</div>
        <div class="text-body-2 cm-cell-hint mb-3">{{ t('comm_policy.redirect_hint') }}</div>
        <v-text-field v-model="redirectTo" type="email" density="comfortable" :label="t('comm_policy.redirect_to')" :disabled="busy || loading" data-testid="comm-policy-redirect-to" />
        <v-text-field
          v-model="redirectUntil"
          type="datetime-local"
          density="comfortable"
          :label="t('comm_policy.redirect_until')"
          :hint="t('comm_policy.redirect_until_hint')"
          persistent-hint
          :error-messages="untilError"
          :disabled="busy || loading || !redirectTo.trim()"
          data-testid="comm-policy-redirect-until"
        />
        <v-text-field v-model="reason" density="comfortable" class="mt-3" :label="t('comm_policy.reason')" :disabled="busy || loading" maxlength="255" data-testid="comm-policy-reason" />
        <div class="d-flex mt-2">
          <v-btn v-if="redirectTo" variant="text" :disabled="busy" @click="clearRedirect">{{ t('comm_policy.remove_redirect') }}</v-btn>
          <v-spacer />
          <v-btn color="primary" variant="flat" :loading="busy" :disabled="!dirty || loading" data-testid="comm-policy-save" @click="save">
            {{ t('comm_policy.save') }}
          </v-btn>
        </div>
      </v-card>

      <v-card variant="outlined" class="pa-4">
        <div class="text-subtitle-1 mb-2">{{ t('comm_policy.history') }}</div>
        <v-table density="compact">
          <thead>
            <tr>
              <th>{{ t('comm_policy.col_date') }}</th>
              <th>{{ t('comm_policy.enabled') }}</th>
              <th>{{ t('comm_policy.redirect_to') }}</th>
              <th>{{ t('comm_policy.reason') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="!policy?.history.length">
              <td colspan="4" class="text-center cm-cell-hint py-4">{{ t('comm_policy.history_empty') }}</td>
            </tr>
            <tr v-for="(h, i) in policy?.history ?? []" :key="i">
              <td>{{ formatDateTime(parseUtc(h.changedAt)) }}</td>
              <td>{{ h.commsEnabled ? t('comm_policy.state_on') : t('comm_policy.state_off') }}</td>
              <td>
                {{ h.redirectTo || '—' }}
                <span v-if="h.redirectTo && h.redirectUntil" class="cm-cell-hint">({{ formatDateTime(parseUtc(h.redirectUntil)) }})</span>
              </td>
              <td>{{ h.reason || '—' }}</td>
            </tr>
          </tbody>
        </v-table>
      </v-card>
    </template>
  </div>
</template>

<script setup lang="ts">
/** Pestaña de la ficha de anagrafica: switch de comunicaciones del sistema y desvío temporal de correo. */
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useToastStore } from '../../anagrafiche/stores/toast.store';
import { commPolicyService, isCommPolicyUnavailable, parseUtc, type CommPolicy } from '../services/commPolicy.service';

const props = defineProps<{ idAnagrafica: number }>();
const { t, locale } = useI18n();
const toast = useToastStore();

const policy = ref<CommPolicy | null>(null);
const commsEnabled = ref(true);
const redirectTo = ref('');
const redirectUntil = ref('');
const reason = ref('');
const loading = ref(false);
const busy = ref(false);
const unavailable = ref(false);
const loadError = ref('');
const untilError = ref('');

function formatDateTime(d: Date | null): string {
  return d ? new Intl.DateTimeFormat(locale.value, { dateStyle: 'short', timeStyle: 'short' }).format(d) : '—';
}

/** UTC → valor de `datetime-local` en hora local del navegador. */
function toLocalInput(value: string | null): string {
  const d = parseUtc(value);
  if (!d) return '';
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

function fill(p: CommPolicy): void {
  policy.value = p;
  commsEnabled.value = p.commsEnabled;
  redirectTo.value = p.redirectTo ?? '';
  redirectUntil.value = toLocalInput(p.redirectUntil);
  reason.value = p.reason ?? '';
  untilError.value = '';
}

const dirty = computed(() => {
  const p = policy.value;
  if (!p) return false;
  return (
    commsEnabled.value !== p.commsEnabled ||
    redirectTo.value.trim() !== (p.redirectTo ?? '') ||
    redirectUntil.value !== toLocalInput(p.redirectUntil) ||
    reason.value.trim() !== (p.reason ?? '')
  );
});

const bannerRedirect = computed(() => {
  const p = policy.value;
  if (!p) return '';
  return p.redirectUntil
    ? (t('comm_policy.banner_redirect_until', { hasta: formatDateTime(parseUtc(p.redirectUntil)), to: p.redirectTo }) as string)
    : (t('comm_policy.banner_redirect', { to: p.redirectTo }) as string);
});

async function reload(): Promise<void> {
  loading.value = true;
  loadError.value = '';
  unavailable.value = false;
  try {
    fill(await commPolicyService.get(props.idAnagrafica));
  } catch (e) {
    if (isCommPolicyUnavailable(e)) unavailable.value = true;
    else loadError.value = e instanceof Error && e.message ? e.message : (t('common.error') as string);
  } finally {
    loading.value = false;
  }
}

function clearRedirect(): void {
  redirectTo.value = '';
  redirectUntil.value = '';
}

async function save(): Promise<void> {
  untilError.value = '';
  let until: string | undefined;
  if (redirectTo.value.trim() && redirectUntil.value) {
    const d = new Date(redirectUntil.value);
    if (Number.isNaN(d.getTime()) || d.getTime() <= Date.now()) {
      untilError.value = t('comm_policy.future_date') as string;
      return;
    }
    until = d.toISOString();
  }
  busy.value = true;
  try {
    fill(
      await commPolicyService.save(props.idAnagrafica, {
        commsEnabled: commsEnabled.value,
        redirectTo: redirectTo.value.trim(),
        redirectUntil: until,
        reason: reason.value.trim(),
      }),
    );
    toast.success(t('comm_policy.saved'));
  } catch (e) {
    toast.error(e instanceof Error && e.message ? e.message : (t('common.error') as string));
  } finally {
    busy.value = false;
  }
}

watch(() => props.idAnagrafica, reload, { immediate: true });
</script>
