<template>
  <div>
    <CmSectionHeader :title="t('ai_admin.voice.title')" :subtitle="t('ai_admin.voice.subtitle')">
      <template #actions>
        <v-btn variant="tonal" :loading="loading" @click="load">{{ t('ai_admin.voice.refresh') }}</v-btn>
      </template>
    </CmSectionHeader>

    <v-alert v-if="error" type="error" variant="tonal" class="mb-4">{{ error }}</v-alert>

    <template v-if="data">
      <v-alert v-if="!data.available" type="warning" variant="tonal" class="mb-4">{{ t('ai_admin.voice.unavailable') }}</v-alert>

      <v-alert
        v-if="data.transcripts_enabled && !data.listener_running"
        type="warning"
        variant="tonal"
        class="mb-4"
      >
        {{ t('ai_admin.voice.listener_down') }}
      </v-alert>

      <v-card variant="outlined" class="pa-4 mb-4">
        <div class="d-flex flex-wrap align-center ga-6">
          <v-switch
            :model-value="data.enabled"
            :label="t('ai_admin.voice.enabled')"
            :disabled="saving !== null"
            color="primary"
            hide-details
            data-testid="voice-enabled"
            @update:model-value="(v: boolean | null) => save('copilot_realtime_enabled', v ? '1' : '0')"
          />
          <v-switch
            :model-value="data.partners_enabled"
            :label="t('ai_admin.voice.partners_enabled')"
            :disabled="saving !== null"
            color="primary"
            hide-details
            data-testid="voice-partners-enabled"
            @update:model-value="(v: boolean | null) => save('copilot_realtime_partners_enabled', v ? '1' : '0')"
          />
          <v-switch
            :model-value="data.transcripts_enabled"
            :label="t('ai_admin.voice.transcripts_enabled')"
            :disabled="saving !== null"
            color="primary"
            hide-details
            data-testid="voice-transcripts-enabled"
            @update:model-value="(v: boolean | null) => save('copilot_realtime_transcripts_enabled', v ? '1' : '0')"
          />
          <v-select
            :model-value="data.model"
            :items="data.models"
            :label="t('ai_admin.voice.model')"
            :disabled="saving !== null"
            density="comfortable"
            variant="outlined"
            hide-details
            style="max-width: 280px"
            @update:model-value="(v: string) => save('copilot_realtime_model', v)"
          />
          <div>
            <div class="text-caption">{{ t('ai_admin.voice.today') }}</div>
            <div class="text-h6">{{ voiceMinutes(data.usage.today_seconds) }} / {{ data.limits.copilot_realtime_global_daily_minutes }}</div>
          </div>
          <div>
            <div class="text-caption">{{ t('ai_admin.voice.partners_today') }}</div>
            <div class="text-h6">{{ voiceMinutes(data.usage.partners_today_seconds) }} / {{ data.limits.copilot_realtime_partners_daily_minutes }}</div>
          </div>
          <div>
            <div class="text-caption">{{ t('ai_admin.voice.month') }}</div>
            <div class="text-h6">{{ voiceMinutes(data.usage.month_seconds) }} / {{ data.limits.copilot_realtime_monthly_minutes }}</div>
          </div>
        </div>
      </v-card>

      <v-card variant="outlined" class="pa-4 mb-4">
        <v-row>
          <v-col v-for="(range, key) in data.ranges" :key="key" cols="12" sm="6" md="4">
            <v-text-field
              v-model="form[key]"
              type="number"
              :min="range.min"
              :max="range.max"
              :label="t('ai_admin.voice.' + shortKey(key))"
              :hint="t('ai_admin.voice.range', { min: range.min, max: range.max })"
              persistent-hint
              density="comfortable"
              variant="outlined"
              :data-testid="'voice-' + shortKey(key)"
            />
          </v-col>
        </v-row>
        <div class="d-flex justify-end mt-2">
          <v-btn color="primary" variant="flat" :loading="saving === 'limits'" :disabled="changed.length === 0" @click="saveLimits">
            {{ t('ai_admin.voice.save') }}
          </v-btn>
        </div>
      </v-card>

      <h3 class="text-subtitle-1 mb-2">{{ t('ai_admin.voice.active') }}</h3>
      <p v-if="!data.active.length" class="text-body-2 mb-4">{{ t('ai_admin.voice.none') }}</p>
      <v-table v-else density="compact" class="mb-4">
        <thead>
          <tr>
            <th>{{ t('ai_admin.voice.user') }}</th>
            <th>{{ t('ai_admin.voice.model') }}</th>
            <th>{{ t('ai_admin.voice.started') }}</th>
            <th />
          </tr>
        </thead>
        <tbody>
          <tr v-for="s in data.active" :key="s.id">
            <td>{{ s.user_id }}</td>
            <td>{{ s.model }}</td>
            <td>{{ new Date(s.started_at).toLocaleString(locale) }}</td>
            <td class="text-right">
              <v-btn size="small" color="error" variant="tonal" @click="hangup(s.id)">{{ t('ai_admin.voice.hangup') }}</v-btn>
            </td>
          </tr>
        </tbody>
      </v-table>

      <AiVoiceHistory class="mb-4" />

      <template v-if="data.users.length">
        <h3 class="text-subtitle-1 mb-2">{{ t('ai_admin.voice.users') }}</h3>
        <v-table density="compact">
          <thead>
            <tr>
              <th>{{ t('ai_admin.voice.user') }}</th>
              <th class="text-right">{{ t('ai_admin.voice.sessions') }}</th>
              <th class="text-right">{{ t('ai_admin.voice.queries') }}</th>
              <th class="text-right">{{ t('ai_admin.voice.minutes') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="u in data.users" :key="u.user_id">
              <td>{{ u.user_id }}</td>
              <td class="text-right">{{ u.sessions }}</td>
              <td class="text-right">{{ u.tool_calls }}</td>
              <td class="text-right">{{ voiceMinutes(u.seconds) }}</td>
            </tr>
          </tbody>
        </v-table>
      </template>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import CmSectionHeader from '../../anagrafiche/components/CmSectionHeader.vue';
import { useToastStore } from '../../anagrafiche/stores/toast.store';
import { aiVoiceService, voiceMinutes, type AiVoiceOverview } from '../services/aiVoice.service';
import AiVoiceHistory from '../components/AiVoiceHistory.vue';
import { errorMessage } from '../format';

const { t, locale } = useI18n();
const toast = useToastStore();

const data = ref<AiVoiceOverview | null>(null);
const loading = ref(false);
const saving = ref<string | null>(null);
const error = ref<string | null>(null);
const form = reactive<Record<string, string>>({});

const shortKey = (key: string | number) => String(key).replace('copilot_realtime_', '');
const changed = computed(() =>
  Object.entries(data.value?.limits ?? {}).filter(([key, value]) => String(form[key]) !== String(value)),
);

async function load() {
  loading.value = true;
  error.value = null;
  try {
    data.value = await aiVoiceService.overview();
    for (const [key, value] of Object.entries(data.value.limits)) form[key] = String(value);
  } catch (e) {
    data.value = null;
    error.value = errorMessage(e);
  } finally {
    loading.value = false;
  }
}

async function run(key: string, action: () => Promise<unknown>) {
  saving.value = key;
  try {
    await action();
    toast.success(t('ai_admin.voice.saved'));
  } catch (e) {
    toast.error(errorMessage(e));
  } finally {
    saving.value = null;
    // Recarga siempre: la pantalla enseña lo que de verdad quedó en el servidor.
    await load();
  }
}

const save = (key: string, value: string) => run(key, () => aiVoiceService.save(key, value));
const hangup = (id: number) => run('hangup', () => aiVoiceService.hangup(id));
const saveLimits = () =>
  run('limits', async () => {
    for (const [key] of changed.value) await aiVoiceService.save(key, String(form[key]));
  });

onMounted(load);
</script>
