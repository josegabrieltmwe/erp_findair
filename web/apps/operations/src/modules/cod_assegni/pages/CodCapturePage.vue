<template>
  <div class="cod-capture" data-testid="cod-capture">
    <header class="cod-capture__hero">
      <div class="cod-capture__wrap">
        <h1 class="cod-capture__title">{{ t("cod_assegni.capture.title") }}</h1>
        <p v-if="state" class="cod-capture__sub" data-testid="cod-batch">
          {{
            state.session.bill_no
              ? t("cod_assegni.capture.batch", { no: state.session.bill_no })
              : t("cod_assegni.capture.batch_plain")
          }}
          <template v-if="state.session.descriz">
            · {{ state.session.descriz }}</template
          >
        </p>
      </div>
    </header>

    <main class="cod-capture__wrap cod-capture__body">
      <v-card v-if="phase === 'loading'" class="pa-4">
        <v-progress-linear
          indeterminate
          color="primary"
          data-testid="cod-loading"
        />
      </v-card>

      <v-card v-else-if="phase === 'error' && failure" class="pa-4">
        <v-alert
          type="warning"
          variant="tonal"
          data-testid="cod-error"
          :data-reason="failureReason"
        >
          <div class="cod-capture__alert-title">
            {{ t(`cod_assegni.capture.${failure.title}`) }}
          </div>
          <div>{{ t(`cod_assegni.capture.${failure.message}`) }}</div>
          <v-btn
            v-if="failure.retry"
            class="mt-3"
            variant="outlined"
            size="small"
            data-testid="cod-retry"
            @click="reload"
          >
            {{ t("cod_assegni.capture.retry") }}
          </v-btn>
        </v-alert>
      </v-card>

      <template v-else-if="state">
        <!-- Fotografiar: una foto por hoja; la cámara trasera del móvil. -->
        <v-card class="pa-4 mb-4" data-testid="cod-scan">
          <h2 class="cod-capture__h2">
            {{ t("cod_assegni.capture.scan_title") }}
          </h2>
          <p class="cod-capture__hint">
            {{ t("cod_assegni.capture.scan_hint") }}
          </p>
          <div class="cod-capture__roles">
            <div v-for="role in roles" :key="role" class="cod-capture__role">
              <v-btn
                block
                color="primary"
                size="large"
                prepend-icon="mdi-camera"
                :loading="uploadingRole === role"
                :disabled="uploadingRole !== null || full"
                :data-testid="`cod-take-${role}`"
                @click="pick(role)"
              >
                {{ t(`cod_assegni.capture.role_${role}`) }}
              </v-btn>
            </div>
          </div>
          <input
            ref="picker"
            type="file"
            accept="image/*"
            capture="environment"
            class="cod-capture__picker"
            data-testid="cod-picker"
            @change="onPicked"
          />
          <p class="cod-capture__count" data-testid="cod-count">
            {{
              t("cod_assegni.capture.files_count", {
                n: state.session.files_count,
                max: state.session.max_files,
              })
            }}
          </p>
          <v-alert
            v-if="uploadMessage"
            :type="uploadFailed ? 'error' : 'success'"
            variant="tonal"
            density="compact"
            data-testid="cod-upload-message"
          >
            {{ uploadMessage }}
          </v-alert>
        </v-card>

        <v-card
          v-if="state.files.length"
          class="pa-4 mb-4"
          data-testid="cod-files"
        >
          <h2 class="cod-capture__h2">
            {{ t("cod_assegni.capture.files_title") }}
          </h2>
          <ul class="cod-capture__files">
            <li v-for="f in state.files" :key="f.id" :data-state="f.stato_proc">
              <span>{{ t(`cod_assegni.capture.role_${f.ruolo}`) }}</span>
              <span class="cod-capture__file-state">
                {{ t(`cod_assegni.capture.state_${f.stato_proc}`) }}
                <template v-if="f.n_righe > 0">
                  ·
                  {{
                    t("cod_assegni.capture.rows", { n: f.n_righe })
                  }}</template
                >
              </span>
            </li>
          </ul>
        </v-card>

        <v-card class="pa-4" data-testid="cod-checks">
          <div class="cod-capture__head">
            <h2 class="cod-capture__h2">
              {{ t("cod_assegni.capture.checks_title") }}
            </h2>
            <v-btn
              size="small"
              variant="text"
              prepend-icon="mdi-refresh"
              data-testid="cod-refresh"
              @click="refresh"
            >
              {{ t("cod_assegni.capture.refresh") }}
            </v-btn>
          </div>
          <p
            v-if="!state.checks.length"
            class="cod-capture__hint"
            data-testid="cod-empty"
          >
            {{ t("cod_assegni.capture.empty") }}
          </p>
          <template v-else>
            <p class="cod-capture__total" data-testid="cod-total">
              {{
                t("cod_assegni.capture.captured", {
                  count: state.captured.count,
                  amount: state.captured.amount,
                })
              }}
            </p>
            <p class="cod-capture__hint">
              {{ t("cod_assegni.capture.captured_hint") }}
            </p>

            <div
              v-for="c in state.checks"
              :key="c.id"
              class="cod-capture__check"
              :data-reviewed="c.reviewed"
              data-testid="cod-check"
            >
              <v-chip
                v-if="c.reviewed"
                size="x-small"
                color="success"
                variant="tonal"
                >{{ t("cod_assegni.capture.reviewed") }}</v-chip
              >
              <v-text-field
                v-model="drafts[c.id].numero_assegno"
                :label="t('cod_assegni.capture.check_number')"
                density="compact"
                hide-details
              />
              <v-text-field
                v-model="drafts[c.id].banca"
                :label="t('cod_assegni.capture.check_bank')"
                density="compact"
                hide-details
              />
              <v-text-field
                v-model="drafts[c.id].documento"
                :label="t('cod_assegni.capture.check_document')"
                density="compact"
                hide-details
              />
              <v-text-field
                v-model="drafts[c.id].importo"
                :label="`${t('cod_assegni.capture.check_amount')}${c.valuta ? ' (' + c.valuta + ')' : ''}`"
                inputmode="decimal"
                density="compact"
                hide-details
              />
            </div>

            <div class="cod-capture__actions">
              <v-btn
                color="primary"
                :loading="saving"
                :disabled="saving"
                data-testid="cod-confirm"
                @click="save(true)"
              >
                {{ t("cod_assegni.capture.confirm_all") }}
              </v-btn>
              <v-btn
                variant="outlined"
                :disabled="saving || !pendingChanges"
                data-testid="cod-save"
                @click="save(false)"
              >
                {{ t("cod_assegni.capture.save") }}
              </v-btn>
            </div>
            <v-alert
              v-if="saveMessage"
              :type="saveFailed ? 'error' : 'success'"
              variant="tonal"
              density="compact"
              class="mt-3"
              data-testid="cod-save-message"
            >
              {{ saveMessage }}
              <ul v-if="saveErrors.length">
                <li v-for="(e, i) in saveErrors" :key="i">{{ e }}</li>
              </ul>
            </v-alert>
          </template>
        </v-card>
      </template>
    </main>
  </div>
</template>

<script setup lang="ts">
/**
 * Captura de contrareembolsos con el móvil: la pantalla a la que lleva el QR de un lote (sustituye a la página `cod_capture`
 * del ERP legado, que el API ya no sirve). No hay usuario ni login: la sesión la abrió el OTP del QR (`bootstrapOtp`, tipo
 * `cod_capture`) y las peticiones las firma el BFF con el Bearer de la aplicación.
 *
 * La persona fotografía las hojas (la foto se reduce en el móvil), espera la lectura (se pregunta mientras haya hojas en
 * cola) y confirma o corrige lo leído MIRANDO el papel. «Revisado» solo significa que lo capturado coincide con el papel: no
 * aprueba nada ni lo asocia a expediciones, eso lo hace un especialista en el ERP. La pantalla no muestra expediciones.
 */
import { computed, onBeforeUnmount, onMounted, reactive, ref } from "vue";
import { useI18n } from "vue-i18n";
import {
  ApiError,
  getOtpBootstrap,
  onOtpSessionLost,
} from "@tmwe/shared-frontend/http";
import { failureKeys } from "@cargo/composables/carrierOffer";
import {
  codCapturePublicService,
  type CaptureRole,
  type CaptureState,
} from "../services/cod_capture_public.service";
import {
  changedRows,
  confirmAll,
  draftOf,
  needsPolling,
  shrinkPhoto,
  type CheckDraft,
} from "../composables/codCapture";

type Phase = "loading" | "ready" | "error";
type Reason = Parameters<typeof failureKeys>[0];

const POLL_MS = 4000;
const roles: CaptureRole[] = ["contrassegno", "summary"];

const { t } = useI18n();
const phase = ref<Phase>("loading");
const state = ref<CaptureState | null>(null);
const failureReason = ref<Reason>("invalid");
const failure = computed(() =>
  phase.value === "error" ? failureKeys(failureReason.value) : null,
);
const sessionLost = ref(false);

const drafts = reactive<Record<number, CheckDraft>>({});
const picker = ref<HTMLInputElement | null>(null);
const pendingRole = ref<CaptureRole>("contrassegno");
const uploadingRole = ref<CaptureRole | null>(null);
const uploadMessage = ref("");
const uploadFailed = ref(false);
const saving = ref(false);
const saveMessage = ref("");
const saveFailed = ref(false);
const saveErrors = ref<string[]>([]);
let timer: ReturnType<typeof setTimeout> | null = null;

const bootstrap = getOtpBootstrap();
const full = computed(
  () =>
    !!state.value &&
    state.value.session.files_count >= state.value.session.max_files,
);
const pendingChanges = computed(
  () => !!state.value && changedRows(state.value.checks, drafts).length > 0,
);

function fail(reason: Reason): void {
  failureReason.value = reason;
  phase.value = "error";
  stopPolling();
}

/** Toma el estado del servidor SIN pisar lo que la persona está escribiendo en una fila que ya tenía. */
function apply(next: CaptureState): void {
  state.value = next;
  for (const c of next.checks) {
    const original = draftOf(c);
    const current = drafts[c.id];
    if (!current) {
      drafts[c.id] = original;
    } else if (changedRows([c], { [c.id]: current }).length === 0) {
      drafts[c.id] = original;
    }
  }
}

async function fetchState(): Promise<CaptureState | null> {
  const res = await codCapturePublicService.session();
  return res.success && res.found !== false && res.data ? res.data : null;
}

async function load(): Promise<void> {
  phase.value = "loading";
  if (!bootstrap) return fail("unavailable");
  if (!bootstrap.ok) return fail(bootstrap.reason);
  try {
    const data = await fetchState();
    if (!data) return fail("not_found");
    apply(data);
    phase.value = "ready";
    schedulePoll();
  } catch {
    if (!sessionLost.value) fail("unavailable");
  }
}

function stopPolling(): void {
  if (timer) clearTimeout(timer);
  timer = null;
}

function schedulePoll(): void {
  stopPolling();
  if (!needsPolling(state.value)) return;
  timer = setTimeout(async () => {
    try {
      const data = await fetchState();
      if (data) apply(data);
    } catch {
      // Un fallo de red al sondear no tira la pantalla: se reintenta en el siguiente turno.
    }
    schedulePoll();
  }, POLL_MS);
}

async function refresh(): Promise<void> {
  try {
    const data = await fetchState();
    if (data) {
      apply(data);
      schedulePoll();
    }
  } catch {
    // Sin red: la pantalla se queda como está.
  }
}

function reload(): void {
  window.location.reload();
}

function pick(role: CaptureRole): void {
  pendingRole.value = role;
  uploadMessage.value = "";
  picker.value?.click();
}

async function onPicked(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (!file) return;
  const role = pendingRole.value;
  uploadingRole.value = role;
  uploadFailed.value = false;
  try {
    const photo = await shrinkPhoto(file);
    const res = await codCapturePublicService.upload(
      role,
      photo.base64,
      photo.mime,
    );
    if (!res.success || res.found === false) throw new Error("upload_rejected");
    uploadMessage.value = t("cod_assegni.capture.upload_ok");
    await refresh();
  } catch (e) {
    if (sessionLost.value) return;
    uploadFailed.value = true;
    uploadMessage.value =
      e instanceof ApiError && e.status === 400 && full.value
        ? t("cod_assegni.capture.upload_full")
        : t("cod_assegni.capture.upload_failed");
  } finally {
    uploadingRole.value = null;
  }
}

async function save(all: boolean): Promise<void> {
  if (!state.value) return;
  const rows = all
    ? confirmAll(state.value.checks, drafts)
    : changedRows(state.value.checks, drafts);
  saveErrors.value = [];
  saveFailed.value = false;
  if (!rows.length) {
    saveMessage.value = t("cod_assegni.capture.nothing_to_save");
    return;
  }
  saving.value = true;
  try {
    const res = await codCapturePublicService.save(rows);
    if (!res.success || !res.data) throw new Error("save_rejected");
    saveErrors.value = res.data.errors ?? [];
    saveFailed.value = saveErrors.value.length > 0;
    saveMessage.value = saveFailed.value
      ? t("cod_assegni.capture.save_errors")
      : t("cod_assegni.capture.saved", { n: res.data.updated });
    // Tras guardar, lo que se muestra es lo que quedó guardado (no los borradores).
    for (const c of res.data.state.checks) drafts[c.id] = draftOf(c);
    apply(res.data.state);
  } catch {
    if (sessionLost.value) return;
    saveFailed.value = true;
    saveMessage.value = t("cod_assegni.capture.save_failed");
  } finally {
    saving.value = false;
  }
}

onMounted(() => {
  onOtpSessionLost(() => {
    sessionLost.value = true;
    fail("session_lost");
  });
  void load();
});
onBeforeUnmount(() => {
  stopPolling();
  onOtpSessionLost(null);
});
</script>

<style scoped lang="scss">
.cod-capture {
  min-height: 100%;
  padding-bottom: 48px;
}
.cod-capture__wrap {
  max-width: 560px;
  margin: 0 auto;
  padding: 0 16px;
}
.cod-capture__hero {
  padding: 20px 0 12px;
}
.cod-capture__title {
  font-size: 1.35rem;
  font-weight: 600;
}
.cod-capture__sub,
.cod-capture__hint {
  color: rgba(var(--v-theme-on-surface), 0.65);
  font-size: 0.9rem;
}
.cod-capture__h2 {
  font-size: 1.05rem;
  font-weight: 600;
  margin-bottom: 4px;
}
.cod-capture__alert-title {
  font-weight: 600;
  margin-bottom: 4px;
}
.cod-capture__roles {
  display: grid;
  gap: 12px;
  margin: 12px 0;
}
.cod-capture__picker {
  display: none;
}
.cod-capture__count {
  font-size: 0.85rem;
  margin: 8px 0;
}
.cod-capture__files {
  list-style: none;
  padding: 0;
  margin: 8px 0 0;
  li {
    display: flex;
    justify-content: space-between;
    gap: 8px;
    padding: 6px 0;
    border-bottom: 1px solid rgba(var(--v-theme-on-surface), 0.08);
  }
  li[data-state="failed"] .cod-capture__file-state {
    color: rgb(var(--v-theme-error));
  }
}
.cod-capture__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.cod-capture__total {
  font-weight: 600;
  margin: 8px 0 2px;
}
.cod-capture__check {
  display: grid;
  gap: 8px;
  padding: 12px 0;
  border-top: 1px solid rgba(var(--v-theme-on-surface), 0.12);
}
.cod-capture__actions {
  display: grid;
  gap: 8px;
  margin-top: 16px;
}
</style>
