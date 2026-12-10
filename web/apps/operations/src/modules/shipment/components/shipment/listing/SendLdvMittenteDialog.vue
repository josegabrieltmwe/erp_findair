<template>
  <AppDialog
    :open="modelValue"
    :title="t('listing.bulk.ldv.title')"
    icon="mdi-email-fast-outline"
    size="xl"
    @close="close"
  >
    <div v-if="s.phase.value === 'loading'" class="py-8 text-center">
      <v-progress-circular indeterminate />
    </div>

    <template v-else-if="s.phase.value === 'edit'">
      <p class="text-caption text-medium-emphasis mb-3">
        {{ t("listing.bulk.ldv.sub") }}
      </p>

      <v-table density="compact" class="ldv-table">
        <thead>
          <tr>
            <th>{{ t("listing.bulk.ldv.col_shipment") }}</th>
            <th style="min-width: 320px">{{ t("listing.bulk.ldv.col_to") }}</th>
            <th>{{ t("listing.bulk.ldv.col_status") }}</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="r in s.rows.value"
            :key="r.id"
            :class="{ 'text-disabled': !r.ready }"
          >
            <td>#{{ r.id }}</td>
            <td>
              <v-combobox
                :model-value="r.to"
                :items="contactItems(r.idCliente)"
                item-title="title"
                item-value="value"
                :return-object="false"
                :disabled="!r.ready"
                multiple
                chips
                closable-chips
                density="compact"
                variant="outlined"
                hide-details="auto"
                :error-messages="rowError(r)"
                :placeholder="t('listing.bulk.ldv.to_placeholder')"
                @update:model-value="(v: string[]) => s.setTo(r.id, v)"
              />
              <div v-if="r.ready && contactsOf(r).length" class="mt-1">
                <v-btn
                  size="x-small"
                  variant="text"
                  prepend-icon="mdi-account-multiple-plus-outline"
                  @click="addClientContactsToAll(r)"
                >
                  {{ t("listing.bulk.ldv.add_all_client") }}
                </v-btn>
              </div>
            </td>
            <td>
              <v-chip
                v-if="r.ready"
                size="small"
                color="success"
                variant="tonal"
                >{{ t("listing.bulk.ldv.ready") }}</v-chip
              >
              <v-chip v-else size="small" color="warning" variant="tonal">{{
                reasonText(r.reason)
              }}</v-chip>
              <div
                v-if="r.ready && r.alreadySentAt"
                class="text-caption text-warning mt-1"
              >
                {{
                  t("listing.bulk.ldv.already_sent", {
                    date: formatWhen(r.alreadySentAt),
                  })
                }}
              </div>
            </td>
          </tr>
        </tbody>
      </v-table>

      <p v-if="s.excluded.value.length" class="text-caption mt-2">
        {{ t("listing.bulk.ldv.excluded", { count: s.excluded.value.length }) }}
      </p>

      <v-combobox
        :model-value="s.cc.value"
        :items="allContactItems"
        item-title="title"
        item-value="value"
        :return-object="false"
        :label="t('listing.bulk.ldv.cc')"
        multiple
        chips
        closable-chips
        density="compact"
        variant="outlined"
        hide-details="auto"
        class="mt-4"
        :error-messages="ccError"
        @update:model-value="(v: string[]) => s.setCc(v)"
      />

      <div v-if="s.allContacts.value.length" class="mt-1">
        <span class="text-caption text-medium-emphasis mr-2">{{
          t("listing.bulk.ldv.contacts_cc")
        }}</span>
        <v-chip
          v-for="c in s.allContacts.value"
          :key="c.email"
          size="small"
          class="mr-1 mb-1"
          prepend-icon="mdi-plus"
          :title="c.email"
          @click="s.addCc(c.email)"
        >
          {{ c.name || c.email }}<span v-if="c.role"> · {{ c.role }}</span>
        </v-chip>
      </div>

      <v-checkbox
        v-model="s.confirmed.value"
        :label="t('listing.bulk.ldv.confirm')"
        density="compact"
        hide-details
        class="mt-2"
      />
    </template>

    <template v-else-if="s.phase.value === 'sending'">
      <p class="mb-2">{{ t("listing.bulk.ldv.sending") }}</p>
      <v-progress-linear
        :model-value="pct"
        :indeterminate="s.progress.value.total === 0"
        height="10"
        rounded
      />
      <p class="text-caption mt-1">
        {{
          t("listing.bulk.ldv.progress", {
            done: s.progress.value.done,
            total: s.progress.value.total,
          })
        }}
      </p>
    </template>

    <template v-else-if="s.phase.value === 'done' && s.result.value">
      <v-alert type="success" variant="tonal" density="compact" class="mb-3">
        {{
          t("listing.bulk.ldv.done", { count: s.result.value.applied.length })
        }}
      </v-alert>
      <ul v-if="s.result.value.applied.length" class="mb-3">
        <li v-for="a in s.result.value.applied" :key="a.id">
          #{{ a.id }} → {{ a.sent_to }}
        </li>
      </ul>
      <v-alert
        v-if="s.result.value.skipped.length"
        type="warning"
        variant="tonal"
        density="compact"
      >
        <div>
          {{
            t("listing.bulk.ldv.skipped", {
              count: s.result.value.skipped.length,
            })
          }}
        </div>
        <ul>
          <li v-for="k in s.result.value.skipped" :key="k.id">
            #{{ k.id }} — {{ reasonText(k.reason) }}
          </li>
        </ul>
      </v-alert>
    </template>

    <template v-else>
      <v-alert type="error" variant="tonal" density="compact">
        {{ t(`listing.bulk.ldv.error.${s.errorKind.value || "send"}`) }}
        <span v-if="s.jobId.value"> (#{{ s.jobId.value }})</span>
      </v-alert>
    </template>

    <template #actions>
      <v-spacer />
      <v-btn variant="text" @click="close">{{
        s.phase.value === "done" ? t("common.close") : t("common.cancel")
      }}</v-btn>
      <v-btn
        v-if="s.phase.value === 'edit'"
        variant="flat"
        color="primary"
        :disabled="!s.sendable.value"
        @click="s.send()"
      >
        {{ t("listing.bulk.ldv.send", { count: s.included.value.length }) }}
      </v-btn>
      <v-btn
        v-if="s.phase.value === 'error' && s.jobId.value"
        variant="flat"
        color="primary"
        @click="s.retryPolling()"
      >
        {{ t("listing.bulk.ldv.retry_status") }}
      </v-btn>
      <v-btn
        v-if="
          s.phase.value === 'error' && s.rows.value.length && !s.jobId.value
        "
        variant="text"
        @click="s.backToEdit()"
      >
        {{ t("listing.bulk.ldv.back") }}
      </v-btn>
    </template>
  </AppDialog>
</template>

<script setup lang="ts">
/**
 * Modal «Enviar etiqueta al remitente» (acción por lotes del listado). La etiqueta es lo que el remitente pega en la
 * carga para que la recogida funcione, así que: solo se envía con la presa confirmada (las demás aparecen excluidas
 * con su motivo), el operador confirma el destinatario de cada envío, puede añadir copias y elegir direcciones de la
 * anagrafica del cliente con un clic. El envío es un trabajo en segundo plano con barra de progreso.
 */
import { computed, watch } from "vue";
import { useI18n } from "vue-i18n";
import AppDialog from "@shared/ui/AppDialog.vue";
import {
  isValidEmail,
  type LdvRow,
} from "@shipment/services/ldvMittente.logic";
import { useLdvMittenteSend } from "@shipment/services/useLdvMittenteSend";

const props = defineProps<{ modelValue: boolean; ids: number[] }>();
const emit = defineEmits<{
  "update:modelValue": [value: boolean];
  sent: [appliedIds: number[]];
}>();

const { t, te, locale } = useI18n();
const s = useLdvMittenteSend();

watch(
  () => props.modelValue,
  (open) => {
    if (open) void s.open(props.ids);
  },
);

watch(
  () => s.phase.value,
  (p) => {
    if (p === "done" && s.result.value)
      emit(
        "sent",
        s.result.value.applied.map((a) => a.id),
      );
  },
);

const pct = computed(() => {
  const { done, total } = s.progress.value;
  return total > 0 ? Math.round((done / total) * 100) : 0;
});

function contactsOf(r: LdvRow) {
  return s.contactsOf(r.idCliente);
}

function contactItems(idCliente: number) {
  return s.contactsOf(idCliente).map((c) => ({
    value: c.email,
    title: c.name ? `${c.name} <${c.email}>` : c.email,
  }));
}

const allContactItems = computed(() =>
  s.allContacts.value.map((c) => ({
    value: c.email,
    title: c.name ? `${c.name} <${c.email}>` : c.email,
  })),
);

function addClientContactsToAll(r: LdvRow): void {
  for (const c of contactsOf(r))
    s.addRecipient(c.email, { idCliente: r.idCliente });
}

function rowError(r: LdvRow): string {
  if (!r.ready) return "";
  if (r.to.length === 0) return t("listing.bulk.ldv.to_required") as string;
  return r.to.every(isValidEmail)
    ? ""
    : (t("listing.bulk.ldv.invalid_email") as string);
}

const ccError = computed(() =>
  s.cc.value.every(isValidEmail)
    ? ""
    : (t("listing.bulk.ldv.invalid_email") as string),
);

function reasonText(reason: string | null): string {
  const key = `listing.bulk.ldv.reason.${reason ?? "NOT_FOUND"}`;
  return te(key) ? (t(key) as string) : String(reason ?? "");
}

function formatWhen(v: string): string {
  const d = new Date(v.replace(" ", "T"));
  return Number.isNaN(d.getTime()) ? v : d.toLocaleString(locale.value);
}

function close(): void {
  emit("update:modelValue", false);
}
</script>
