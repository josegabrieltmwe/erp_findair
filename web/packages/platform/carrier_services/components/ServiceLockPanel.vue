<template>
  <v-card variant="outlined" class="pa-4 mt-4">
    <div class="d-flex align-center flex-wrap ga-2">
      <span class="font-weight-medium">{{ t('carrier_services.lock.title') }}</span>
      <span v-if="status" class="cm-cell-hint">{{ t('carrier_services.lock.status', { locked: status.locked, total: status.customers }) }}</span>
      <v-spacer />
      <v-btn size="small" variant="text" :loading="loading" @click="refresh">{{ t('carrier_services.lock.check') }}</v-btn>
      <v-btn size="small" variant="tonal" color="warning" :disabled="busy" @click="preview('lock')">{{ t('carrier_services.lock.lock_all') }}</v-btn>
      <v-btn size="small" variant="tonal" :disabled="busy" @click="preview('unlock')">{{ t('carrier_services.lock.unlock_all') }}</v-btn>
    </div>
    <p class="cm-cell-hint mt-2 mb-0">{{ t('carrier_services.lock.hint') }}</p>

    <v-dialog :model-value="!!pending" max-width="520" @update:model-value="pending = null">
      <v-card v-if="pending">
        <v-card-title>{{ t(`carrier_services.lock.confirm_title_${pending.mode}`) }}</v-card-title>
        <v-card-text>
          <p v-if="pending.mode === 'lock'">
            {{ t('carrier_services.lock.preview_lock', { n: (pending.result.inserted ?? 0) + (pending.result.reactivated ?? 0), total: pending.result.customers ?? 0 }) }}
          </p>
          <p v-else>{{ t('carrier_services.lock.preview_unlock', { n: pending.result.removed ?? 0 }) }}</p>
          <p class="cm-cell-hint">{{ t('carrier_services.lock.preview_hint') }}</p>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="pending = null">{{ t('common.cancel') }}</v-btn>
          <v-btn color="primary" variant="flat" :loading="busy" @click="apply">{{ t('carrier_services.lock.apply') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </v-card>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { supplierServiceService, type LockResult, type LockStatus } from '../services/supplierService.service';

const props = defineProps<{ serviceId: number }>();
const emit = defineEmits<{ (e: 'notify', kind: 'success' | 'error', message: string): void }>();
const { t } = useI18n();

const status = ref<LockStatus | null>(null);
const loading = ref(false);
const busy = ref(false);
const pending = ref<{ mode: 'lock' | 'unlock'; result: LockResult } | null>(null);


async function refresh(): Promise<void> {
  loading.value = true;
  try {
    status.value = await supplierServiceService.lockStatus(props.serviceId);
  } catch (e) {
    emit('notify', 'error', e instanceof Error ? e.message : String(e));
  } finally {
    loading.value = false;
  }
}

async function preview(mode: 'lock' | 'unlock'): Promise<void> {
  busy.value = true;
  try {
    pending.value = { mode, result: await supplierServiceService.lockCustomers(props.serviceId, mode, true) };
  } catch (e) {
    emit('notify', 'error', e instanceof Error ? e.message : String(e));
  } finally {
    busy.value = false;
  }
}

async function apply(): Promise<void> {
  if (!pending.value) return;
  busy.value = true;
  try {
    const mode = pending.value.mode;
    const res = await supplierServiceService.lockCustomers(props.serviceId, mode, false);
    status.value = { locked: res.locked ?? 0, customers: res.customers ?? 0 };
    emit('notify', 'success', t(`carrier_services.lock.done_${mode}`, { locked: res.locked ?? 0, total: res.customers ?? 0 }));
    pending.value = null;
  } catch (e) {
    emit('notify', 'error', e instanceof Error ? e.message : String(e));
  } finally {
    busy.value = false;
  }
}

watch(() => props.serviceId, () => {
  status.value = null;
  pending.value = null;
});
</script>
