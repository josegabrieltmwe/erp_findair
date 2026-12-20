<template>
  <v-dialog :model-value="modelValue" max-width="520" @update:model-value="emit('update:modelValue', $event)">
    <v-card v-if="service">
      <v-card-title>{{ t('carrier_services.clone_dlg.title') }}</v-card-title>
      <v-card-text>
        <p class="mb-3">{{ t('carrier_services.confirm_clone', { name: service.descr || '#' + service.id }) }}</p>
        <CmPaesiSelect
          :model-value="paeseId"
          :label="t('carrier_services.clone_dlg.new_origin')"
          @select="onSelect"
        />
        <v-checkbox
          v-model="linkVariant"
          :label="t('carrier_services.clone_dlg.link_variant')"
          :disabled="!iso"
          density="compact"
          hide-details
        />
        <p class="cm-cell-hint mt-1">{{ t(linkVariant && iso ? 'carrier_services.clone_dlg.hint_variant' : 'carrier_services.clone_dlg.hint_plain') }}</p>
        <v-alert v-if="error" type="error" variant="tonal" density="compact" class="mt-3">{{ error }}</v-alert>
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn variant="text" @click="emit('update:modelValue', false)">{{ t('common.cancel') }}</v-btn>
        <v-btn color="primary" variant="flat" :loading="busy" @click="submit">{{ t('carrier_services.clone') }}</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import CmPaesiSelect from '../../geographic_config/components/CmPaesiSelect.vue';
import type { PaeseLite } from '../../geographic_config/services/paesi.service';
import { supplierServiceService, type CarrierService } from '../services/supplierService.service';

const props = defineProps<{ modelValue: boolean; service: CarrierService | null }>();
const emit = defineEmits<{ (e: 'update:modelValue', v: boolean): void; (e: 'done', newId: number | null): void }>();
const { t } = useI18n();

const paeseId = ref<number | null>(null);
const iso = ref('');
const linkVariant = ref(true);
const busy = ref(false);
const error = ref<string | null>(null);

watch(() => props.modelValue, (open) => {
  if (open) {
    paeseId.value = null;
    iso.value = '';
    linkVariant.value = true;
    error.value = null;
  }
});

function onSelect(p: PaeseLite | null): void {
  paeseId.value = p ? p.id : null;
  iso.value = p ? String(p.ISO2 || p.ISO || '').toUpperCase() : '';
}

async function submit(): Promise<void> {
  if (!props.service) return;
  busy.value = true;
  error.value = null;
  try {
    const id = await supplierServiceService.cloneTo(props.service.id, { fromPaeseIso: iso.value, linkVariant: !!iso.value && linkVariant.value });
    emit('update:modelValue', false);
    emit('done', id);
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  } finally {
    busy.value = false;
  }
}
</script>
