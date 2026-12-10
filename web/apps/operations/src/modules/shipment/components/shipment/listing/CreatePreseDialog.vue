<template>
  <AppDialog
    :open="modelValue"
    :title="t('listing.bulk.prese.title')"
    icon="mdi-package-variant-plus"
    size="xl"
    :persistent="s.phase.value === 'running'"
    @close="close"
  >
    <v-alert
      v-if="s.phase.value === 'confirm'"
      type="warning"
      variant="tonal"
      density="compact"
      class="mb-3"
    >
      {{
        t("listing.bulk.prese.warning", {
          count: s.rows.value.length - excludedCount,
        })
      }}
    </v-alert>

    <v-progress-linear
      v-if="s.phase.value !== 'confirm'"
      :model-value="pct"
      height="8"
      rounded
      class="mb-3"
    />
    <div v-if="s.phase.value !== 'confirm'" class="text-caption mb-3">
      {{
        t("listing.bulk.prese.progress", {
          done: s.finished.value,
          total: s.total.value,
        })
      }}
    </div>

    <v-table density="compact">
      <thead>
        <tr>
          <th>{{ t("listing.bulk.ldv.col_shipment") }}</th>
          <th>{{ t("listing.bulk.ldv.col_status") }}</th>
          <th />
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="r in s.rows.value"
          :key="r.id"
          :class="{ 'text-disabled': r.state === 'excluded' }"
        >
          <td>#{{ r.id }}</td>
          <td>
            <v-progress-circular
              v-if="r.state === 'running'"
              size="14"
              width="2"
              indeterminate
              class="mr-1"
            />
            <span :class="stateClass(r.state)">{{ stateText(r) }}</span>
            <span v-if="r.tracking" class="text-caption text-medium-emphasis">
              · {{ r.tracking }}</span
            >
          </td>
          <td class="text-right">
            <v-btn
              v-if="s.phase.value === 'done' && s.canRetry(r)"
              size="x-small"
              variant="tonal"
              @click="s.retry(r.id)"
            >
              {{ t("listing.bulk.prese.retry") }}
            </v-btn>
          </td>
        </tr>
      </tbody>
    </v-table>

    <v-checkbox
      v-if="s.phase.value === 'confirm'"
      v-model="s.confirmed.value"
      density="compact"
      hide-details
      class="mt-3"
      :label="t('listing.bulk.prese.confirm')"
    />

    <div v-if="s.phase.value === 'done'" class="mt-3">
      <v-alert type="info" variant="tonal" density="compact">
        {{
          t("listing.bulk.prese.summary", {
            created: s.summary.value.created,
            nopickup: s.summary.value.labelNoPickup,
            already: s.summary.value.already,
            errors: s.summary.value.errors,
          })
        }}
        <span v-if="s.summary.value.cancelled">
          ·
          {{
            t("listing.bulk.prese.cancelled_n", {
              count: s.summary.value.cancelled,
            })
          }}
        </span>
      </v-alert>
    </div>

    <template #actions>
      <v-spacer />
      <v-btn
        v-if="s.phase.value === 'running'"
        variant="text"
        :disabled="s.cancelRequested.value"
        @click="s.cancel()"
      >
        {{
          s.cancelRequested.value
            ? t("listing.bulk.prese.cancelling")
            : t("common.cancel")
        }}
      </v-btn>
      <v-btn v-else variant="text" @click="close">
        {{ s.phase.value === "done" ? t("common.close") : t("common.cancel") }}
      </v-btn>
      <v-btn
        v-if="s.phase.value === 'confirm'"
        variant="flat"
        color="primary"
        :disabled="!s.startable.value"
        @click="s.start()"
      >
        {{
          t("listing.bulk.prese.start", {
            count: s.rows.value.length - excludedCount,
          })
        }}
      </v-btn>
      <v-btn
        v-if="s.phase.value === 'done' && s.senderIds.value.length"
        variant="flat"
        color="primary"
        prepend-icon="mdi-email-fast-outline"
        @click="sendToSender"
      >
        {{
          t("listing.bulk.prese.send_ldv", { count: s.senderIds.value.length })
        }}
      </v-btn>
    </template>
  </AppDialog>
</template>

<script setup lang="ts">
import { computed, watch } from "vue";
import { useI18n } from "vue-i18n";
import AppDialog from "@shared/ui/AppDialog.vue";
import type {
  PreseCandidate,
  PreseRow,
  PreseState,
} from "@shipment/services/createPrese.logic";
import { useCreatePrese } from "@shipment/services/useCreatePrese";

const props = defineProps<{
  modelValue: boolean;
  candidates: PreseCandidate[];
}>();
const emit = defineEmits<{
  "update:modelValue": [value: boolean];
  /** Se ha tocado el listado (hay etiquetas nuevas): relee. */
  changed: [];
  /** Abrir el envío de la etiqueta al remitente con las presas creadas. */
  "send-ldv": [ids: number[]];
}>();

const i18n = useI18n();
const { t, te } = i18n;
const s = useCreatePrese(i18n);

const excludedCount = computed(
  () => s.rows.value.filter((r) => r.state === "excluded").length,
);
const pct = computed(() =>
  s.total.value ? Math.round((s.finished.value / s.total.value) * 100) : 0,
);

watch(
  () => props.modelValue,
  (open) => {
    if (open) s.init(props.candidates);
  },
);

function stateClass(st: PreseState): string {
  if (st === "created") return "text-success";
  if (st === "error") return "text-error";
  if (st === "label_no_pickup" || st === "already") return "text-warning";
  return "";
}

function stateText(r: PreseRow): string {
  const base = t(`listing.bulk.prese.state.${r.state}`);
  if (r.state === "excluded") {
    const k = `listing.bulk.prese.exclude.${r.reason}`;
    return te(k) ? t(k) : base;
  }
  if (r.state === "label_no_pickup") {
    const why = r.message || t(`listing.bulk.prese.pickup.${r.reason}`);
    return `${base}: ${why}`;
  }
  if (
    (r.state === "error" || r.state === "already") &&
    (r.message || r.reason)
  ) {
    return `${base}: ${r.message || r.reason}`;
  }
  return base;
}

function sendToSender(): void {
  const ids = s.senderIds.value;
  close();
  emit("send-ldv", ids);
}

function close(): void {
  if (s.phase.value === "running") return;
  if (s.phase.value === "done" && s.rows.value.some((r) => r.hasLabel))
    emit("changed");
  emit("update:modelValue", false);
}
</script>
