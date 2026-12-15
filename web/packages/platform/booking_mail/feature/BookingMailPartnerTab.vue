<template>
  <div>
    <v-alert v-if="unavailable" type="info" variant="tonal" data-testid="booking-mail-unavailable">
      {{ t('booking_mail.unavailable') }}
    </v-alert>

    <template v-else>
      <div class="d-flex align-center mb-3">
        <span class="text-body-2 cm-cell-hint">{{ t('booking_mail.hint') }}</span>
        <v-spacer />
        <v-btn color="primary" :prepend-icon="mdiPlus" :disabled="loading || !!loadError" data-testid="booking-mail-new" @click="openForm(null)">
          {{ t('booking_mail.add') }}
        </v-btn>
      </div>

      <v-alert v-if="loadError" type="error" variant="tonal" class="mb-4">{{ loadError }}</v-alert>

      <v-card v-else class="pa-4" variant="outlined">
        <v-table density="compact">
          <thead>
            <tr>
              <th>{{ t('booking_mail.col_email') }}</th>
              <th>{{ t('booking_mail.col_enabled') }}</th>
              <th>{{ t('booking_mail.col_updated') }}</th>
              <th class="text-right">{{ t('common.actions') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="!loading && !items.length">
              <td colspan="4" class="text-center cm-cell-hint py-4">{{ t('booking_mail.empty') }}</td>
            </tr>
            <tr v-for="a in items" :key="a.id" :data-testid="`booking-mail-row-${a.id}`">
              <td>{{ a.email }}</td>
              <td>
                <v-switch
                  :model-value="a.enabled"
                  :disabled="busy"
                  :aria-label="t('booking_mail.col_enabled')"
                  color="primary"
                  density="compact"
                  hide-details
                  @update:model-value="(v) => toggle(a, !!v)"
                />
              </td>
              <td>{{ formatDate(a.updatedAt) }}</td>
              <td class="text-right">
                <v-btn size="small" variant="text" :icon="mdiPencil" :title="t('common.edit')" @click="openForm(a)" />
                <v-btn size="small" variant="text" color="error" :icon="mdiDelete" :title="t('common.delete')" @click="remove(a)" />
              </td>
            </tr>
          </tbody>
        </v-table>
      </v-card>

      <div v-if="!loading && !loadError && !items.some((a) => a.enabled)" class="text-body-2 cm-cell-hint mt-3">
        {{ t('booking_mail.fallback', { email: defaultEmail }) }}
      </div>
    </template>

    <AppDialog :open="formOpen" :title="editing ? t('booking_mail.edit') : t('booking_mail.add')" icon="mdi-email-outline" size="confirm" @close="formOpen = false">
      <v-text-field v-model="email" type="email" autofocus :label="t('booking_mail.col_email')" :error-messages="formError" @keyup.enter="save" />
      <template #actions>
        <v-spacer />
        <v-btn variant="text" @click="formOpen = false">{{ t('common.cancel') }}</v-btn>
        <v-btn color="primary" variant="flat" :loading="busy" :disabled="!email.trim()" data-testid="booking-mail-save" @click="save">
          {{ t('common.save') }}
        </v-btn>
      </template>
    </AppDialog>
  </div>
</template>

<script setup lang="ts">
/** Pestaña de la ficha de anagrafica: correos de ESTE partner que reciben los avisos de reserva. */
import { ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { mdiDelete, mdiPencil, mdiPlus } from '@mdi/js';
import AppDialog from '../../ui/AppDialog.vue';
import { useToastStore } from '../../anagrafiche/stores/toast.store';
import { useConfirm } from '../../anagrafiche/composables/useConfirm';
import {
  bookingMailService,
  isBookingMailUnavailable,
  type BookingMailAddress,
  type BookingMailList,
} from '../services/bookingMail.service';

const props = defineProps<{ idAnagrafica: number }>();
const { t, locale } = useI18n();
const toast = useToastStore();
const confirm = useConfirm();

const items = ref<BookingMailAddress[]>([]);
const defaultEmail = ref('');
const loading = ref(false);
const busy = ref(false);
const unavailable = ref(false);
const loadError = ref('');
const formOpen = ref(false);
const formError = ref('');
const editing = ref<BookingMailAddress | null>(null);
const email = ref('');

function errMsg(e: unknown): string {
  return e instanceof Error && e.message ? e.message : (t('common.error') as string);
}

function apply(list: BookingMailList): void {
  items.value = list.items;
  defaultEmail.value = list.defaultEmail;
}

/** `updated_at` llega en UTC sin zona. */
function formatDate(value: string | null): string {
  if (!value) return '—';
  const d = new Date(`${value.replace(' ', 'T')}Z`);
  return Number.isNaN(d.getTime()) ? value : new Intl.DateTimeFormat(locale.value, { dateStyle: 'short' }).format(d);
}

async function reload(): Promise<void> {
  loading.value = true;
  loadError.value = '';
  unavailable.value = false;
  items.value = [];
  try {
    apply(await bookingMailService.list(props.idAnagrafica));
  } catch (e) {
    if (isBookingMailUnavailable(e)) unavailable.value = true;
    else loadError.value = errMsg(e);
  } finally {
    loading.value = false;
  }
}

function openForm(row: BookingMailAddress | null): void {
  editing.value = row;
  email.value = row?.email ?? '';
  formError.value = '';
  formOpen.value = true;
}

async function save(): Promise<void> {
  if (!email.value.trim() || busy.value) return;
  busy.value = true;
  formError.value = '';
  try {
    apply(
      editing.value
        ? await bookingMailService.update(editing.value.id, { email: email.value.trim() })
        : await bookingMailService.add(props.idAnagrafica, email.value.trim()),
    );
    formOpen.value = false;
    toast.success(t('booking_mail.saved'));
  } catch (e) {
    formError.value = errMsg(e);
  } finally {
    busy.value = false;
  }
}

async function toggle(row: BookingMailAddress, enabled: boolean): Promise<void> {
  busy.value = true;
  try {
    apply(await bookingMailService.update(row.id, { enabled }));
    toast.success(t('booking_mail.saved'));
  } catch (e) {
    toast.error(errMsg(e));
  } finally {
    busy.value = false;
  }
}

async function remove(row: BookingMailAddress): Promise<void> {
  const ok = await confirm.askDanger(
    t('booking_mail.confirm_delete_message', { email: row.email }),
    t('booking_mail.confirm_delete_title'),
  );
  if (!ok) return;
  try {
    apply(await bookingMailService.remove(row.id));
    toast.success(t('booking_mail.deleted'));
  } catch (e) {
    toast.error(errMsg(e));
  }
}

watch(() => props.idAnagrafica, reload, { immediate: true });
</script>
