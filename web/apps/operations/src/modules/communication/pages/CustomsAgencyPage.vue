<template>
  <div class="customs" data-testid="customs-agency">
    <header class="customs__hero">
      <div class="customs__wrap">
        <h1 class="customs__title" data-testid="customs-title">
          {{
            task
              ? t(`communication.customsAgency.title_${task.quale}`, {
                  id: task.shipment_id,
                  date: task.date,
                })
              : t("communication.customsAgency.title_plain")
          }}
        </h1>
      </div>
    </header>

    <main class="customs__wrap customs__body">
      <v-card v-if="phase === 'loading'" class="pa-4">
        <v-progress-linear
          indeterminate
          color="primary"
          data-testid="customs-loading"
        />
      </v-card>

      <v-card v-else-if="phase === 'error' && failure" class="pa-4">
        <v-alert
          type="warning"
          variant="tonal"
          data-testid="customs-error"
          :data-reason="failureReason"
        >
          <div class="customs__alert-title">
            {{ t(`communication.customsAgency.${failure.title}`) }}
          </div>
          <div>{{ t(`communication.customsAgency.${failure.message}`) }}</div>
          <v-btn
            v-if="failure.retry"
            class="mt-3"
            variant="outlined"
            size="small"
            @click="reload"
            >{{ t("communication.customsAgency.retry") }}</v-btn
          >
        </v-alert>
      </v-card>

      <template v-else-if="task">
        <v-card class="pa-4 mb-4" data-testid="customs-freight">
          <h2 class="customs__h2">
            {{ t("communication.customsAgency.freight_title") }}
          </h2>
          <h3 class="customs__h3">
            {{ t("communication.customsAgency.parcels") }}
          </h3>
          <ul v-if="task.parcels.length" class="customs__list">
            <li v-for="p in task.parcels" :key="p.n">{{ parcelLine(p) }}</li>
          </ul>
          <p v-else class="customs__hint">
            {{ t("communication.customsAgency.no_parcels") }}
          </p>
          <dl class="customs__dl">
            <dt>{{ t("communication.customsAgency.colli") }}</dt>
            <dd>{{ task.freight.colli }}</dd>
            <dt>{{ t("communication.customsAgency.from_airport") }}</dt>
            <dd>{{ task.freight.from_airport }}</dd>
            <dt>{{ t("communication.customsAgency.to_airport") }}</dt>
            <dd>{{ task.freight.to_airport }}</dd>
            <dt>{{ t("communication.customsAgency.goods") }}</dt>
            <dd>{{ task.freight.goods }}</dd>
            <dt>{{ t("communication.customsAgency.service_cost") }}</dt>
            <dd>{{ money(task.freight.service_cost, "EUR") }}</dd>
            <dt>{{ t("communication.customsAgency.custom_value") }}</dt>
            <dd>
              {{ money(task.freight.custom_value, task.freight.currency) }}
            </dd>
            <dt>{{ t("communication.customsAgency.duty") }}</dt>
            <dd>{{ dutyLabel }}</dd>
          </dl>
          <template v-if="task.description">
            <h3 class="customs__h3">
              {{ t("communication.customsAgency.description") }}
            </h3>
            <p class="customs__pre">{{ task.description }}</p>
          </template>
        </v-card>

        <v-card class="pa-4 mb-4" data-testid="customs-files">
          <h2 class="customs__h2">
            {{ t("communication.customsAgency.files_title") }}
          </h2>
          <ul v-if="task.files.length" class="customs__list">
            <li v-for="f in task.files" :key="f.id">
              <a :href="fileLink(f.id)" data-testid="customs-file">{{
                f.label
              }}</a>
            </li>
          </ul>
          <p v-else class="customs__hint">
            {{ t("communication.customsAgency.no_files") }}
          </p>

          <v-text-field
            v-model="label"
            :label="t('communication.customsAgency.file_label')"
            maxlength="150"
            density="compact"
            class="mt-3"
          />
          <input
            ref="picker"
            type="file"
            class="customs__picker"
            :accept="accept"
            data-testid="customs-picker"
            @change="onFile"
          />
          <p class="customs__hint">
            {{
              t("communication.customsAgency.upload_hint", {
                formats: task.upload.extensions.join(", "),
                mb: Math.round(task.upload.max_bytes / 1048576),
              })
            }}
          </p>
          <v-btn
            color="primary"
            prepend-icon="mdi-upload"
            :loading="uploading"
            :disabled="uploading"
            data-testid="customs-upload"
            @click="picker?.click()"
          >
            {{ t("communication.customsAgency.upload") }}
          </v-btn>
          <v-alert
            v-if="uploadMessage"
            :type="uploadFailed ? 'error' : 'success'"
            variant="tonal"
            density="compact"
            class="mt-3"
            data-testid="customs-upload-message"
          >
            {{ uploadMessage }}
          </v-alert>
        </v-card>

        <v-card class="pa-4" data-testid="customs-thread">
          <h2 class="customs__h2">
            {{ t("communication.customsAgency.qa_title") }}
          </h2>
          <p v-if="!task.thread.messages.length" class="customs__hint">
            {{ t("communication.customsAgency.no_messages") }}
          </p>
          <table v-else class="customs__table">
            <caption class="customs__hint">
              {{
                t("communication.customsAgency.newest_first")
              }}
            </caption>
            <tbody>
              <tr
                v-for="m in task.thread.messages"
                :key="m.id"
                :class="{ customs__agent: m.from === 'agent' }"
              >
                <th scope="row">
                  {{ t(`communication.customsAgency.from_${m.from}`) }}<br />{{
                    when(m.sent_at)
                  }}
                </th>
                <td class="customs__pre">{{ m.body }}</td>
              </tr>
            </tbody>
          </table>

          <v-select
            v-model="status"
            :items="statusItems"
            :label="t('communication.customsAgency.status_label')"
            density="compact"
            class="mt-4"
            data-testid="customs-status"
          />
          <v-textarea
            v-model="question"
            :label="t('communication.customsAgency.question_label')"
            rows="4"
            maxlength="4000"
            counter
            data-testid="customs-question"
          />
          <v-btn
            color="primary"
            :loading="saving"
            :disabled="saving"
            data-testid="customs-save"
            @click="save"
            >{{ t("communication.customsAgency.save") }}</v-btn
          >
          <v-alert
            v-if="saveMessage"
            :type="saveFailed ? 'error' : 'success'"
            variant="tonal"
            density="compact"
            class="mt-3"
            data-testid="customs-save-message"
          >
            {{ saveMessage }}
          </v-alert>
        </v-card>
      </template>
    </main>
  </div>
</template>

<script setup lang="ts">
/**
 * Tarea de la agencia de aduanas (sustituye a la página HTML `public_customs_thread` del API). Sin usuario ni login: la sesión
 * la abrió el enlace firmado del correo (`bootstrapOtp`, tipo `customs_thread`; el «OTP» es el token y el id la expedición) y
 * las peticiones las firma el BFF con el Bearer de la aplicación. La agencia ve los datos de la carga, descarga y sube ficheros,
 * lee el hilo y puede cambiar el estado del despacho o hacer una pregunta (el API no devuelve nada fuera de la tarea).
 */
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { getOtpBootstrap, onOtpSessionLost } from "@tmwe/shared-frontend/http";
import { failureKeys } from "@cargo/composables/carrierOffer";
import {
  customsAgencyLinks,
  customsAgencyService,
  type CustomsTask,
} from "../services/customs_agency.service";

type Phase = "loading" | "ready" | "error";
type Reason = Parameters<typeof failureKeys>[0];

const { t } = useI18n();
const phase = ref<Phase>("loading");
const task = ref<CustomsTask | null>(null);
const failureReason = ref<Reason>("invalid");
const failure = computed(() =>
  phase.value === "error" ? failureKeys(failureReason.value) : null,
);
const sessionLost = ref(false);

const picker = ref<HTMLInputElement | null>(null);
const label = ref("");
const uploading = ref(false);
const uploadMessage = ref("");
const uploadFailed = ref(false);

const status = ref<"S" | "N">("N");
const question = ref("");
const saving = ref(false);
const saveMessage = ref("");
const saveFailed = ref(false);

const bootstrap = getOtpBootstrap();
const accept = computed(() =>
  task.value ? task.value.upload.extensions.map((e) => `.${e}`).join(",") : "",
);
const statusItems = computed(() => [
  { title: t("communication.customsAgency.status_N"), value: "N" },
  { title: t("communication.customsAgency.status_S"), value: "S" },
]);
const DUTIES = ["EC", "CC", "DP", "IC", "NN"];
const dutyLabel = computed(() => {
  const d = task.value?.freight.duty ?? "";
  return DUTIES.includes(d) ? t(`communication.customsAgency.duty_${d}`) : d;
});

function parcelLine(p: CustomsTask["parcels"][number]): string {
  return `${p.n} > ${p.l} x ${p.w}, h: ${p.h} cm, ${p.weight.toFixed(2)} kg`;
}
function money(value: number, currency: string): string {
  return `${Number(value).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`.trim();
}
function when(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ""
    : `${d.toISOString().slice(0, 16).replace("T", " ")} UTC`;
}
const fileLink = customsAgencyLinks.file;

function fail(reason: Reason): void {
  failureReason.value = reason;
  phase.value = "error";
}
function reload(): void {
  window.location.reload();
}
function apply(next: CustomsTask): void {
  task.value = next;
  status.value = next.thread.resolved ? "S" : "N";
}

async function load(): Promise<void> {
  phase.value = "loading";
  if (!bootstrap) return fail("unavailable");
  if (!bootstrap.ok) return fail(bootstrap.reason);
  try {
    const res = await customsAgencyService.get();
    if (!res.success || res.found === false || !res.data)
      return fail("not_found");
    apply(res.data);
    phase.value = "ready";
  } catch {
    if (!sessionLost.value) fail("unavailable");
  }
}

async function save(): Promise<void> {
  if (!task.value) return;
  const text = question.value.trim();
  const body: { sdoganam?: "S" | "N"; crm_txt?: string } = {
    sdoganam: status.value,
  };
  if (text) body.crm_txt = text;
  saving.value = true;
  saveFailed.value = false;
  try {
    const res = await customsAgencyService.update(body);
    if (!res.success) throw new Error("rejected");
    if (res.data) apply(res.data);
    question.value = "";
    saveMessage.value = t(
      res.question
        ? "communication.customsAgency.saved_question"
        : "communication.customsAgency.saved",
    );
  } catch {
    if (sessionLost.value) return;
    saveFailed.value = true;
    saveMessage.value = t("communication.customsAgency.save_failed");
  } finally {
    saving.value = false;
  }
}

async function onFile(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (!file || !task.value) return;
  if (file.size > task.value.upload.max_bytes) {
    uploadFailed.value = true;
    uploadMessage.value = t("communication.customsAgency.file_too_big");
    return;
  }
  uploading.value = true;
  uploadFailed.value = false;
  try {
    const res = await customsAgencyService.upload(file, label.value.trim());
    if (!res.success) throw new Error("rejected");
    uploadMessage.value = t("communication.customsAgency.uploaded");
    label.value = "";
    const fresh = await customsAgencyService.get().catch(() => null);
    if (fresh?.data) apply(fresh.data);
  } catch {
    if (sessionLost.value) return;
    uploadFailed.value = true;
    uploadMessage.value = t("communication.customsAgency.upload_failed");
  } finally {
    uploading.value = false;
  }
}

onMounted(() => {
  onOtpSessionLost(() => {
    sessionLost.value = true;
    fail("session_lost");
  });
  void load();
});
onBeforeUnmount(() => onOtpSessionLost(null));
</script>

<style scoped lang="scss">
.customs {
  min-height: 100%;
  padding-bottom: 48px;
}
.customs__wrap {
  max-width: 900px;
  margin: 0 auto;
  padding: 0 16px;
}
.customs__hero {
  padding: 20px 0 12px;
}
.customs__title {
  font-size: 1.3rem;
  font-weight: 600;
}
.customs__h2 {
  font-size: 1.1rem;
  font-weight: 600;
  margin-bottom: 8px;
}
.customs__h3 {
  font-size: 1rem;
  font-weight: 600;
  margin: 12px 0 4px;
}
.customs__hint {
  color: rgba(var(--v-theme-on-surface), 0.65);
  font-size: 0.9rem;
}
.customs__alert-title {
  font-weight: 600;
  margin-bottom: 4px;
}
.customs__dl {
  display: grid;
  grid-template-columns: max-content 1fr;
  gap: 4px 16px;
  margin: 8px 0 0;
  dt {
    font-weight: 600;
  }
  dd {
    margin: 0;
  }
}
.customs__list {
  padding-left: 20px;
}
.customs__picker {
  display: none;
}
.customs__pre {
  white-space: pre-wrap;
}
.customs__table {
  width: 100%;
  border-collapse: collapse;
  th,
  td {
    text-align: left;
    vertical-align: top;
    padding: 6px 8px;
    border-bottom: 1px solid rgba(var(--v-theme-on-surface), 0.12);
  }
  th {
    white-space: nowrap;
  }
}
.customs__agent {
  background: rgba(var(--v-theme-primary), 0.08);
}
</style>
