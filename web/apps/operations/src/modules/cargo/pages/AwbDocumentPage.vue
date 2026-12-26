<template>
  <div class="awb-doc" data-testid="awb-document">
    <header class="awb-doc__hero">
      <div class="awb-doc__wrap">
        <h1 class="awb-doc__title">{{ t("cargo.awbDocument.title") }}</h1>
        <p v-if="docLabel" class="awb-doc__sub" data-testid="awb-doc-name">
          {{ docLabel }}
        </p>
      </div>
    </header>

    <main class="awb-doc__wrap">
      <v-card v-if="phase === 'loading'" class="pa-4">
        <v-progress-linear
          indeterminate
          color="primary"
          data-testid="awb-loading"
        />
      </v-card>

      <v-card v-else-if="phase === 'error' && failure" class="pa-4">
        <v-alert
          type="warning"
          variant="tonal"
          data-testid="awb-error"
          :data-reason="failureReason"
        >
          <div class="awb-doc__alert-title">
            {{ t(`cargo.awbDocument.${failure.title}`) }}
          </div>
          <div>{{ t(`cargo.awbDocument.${failure.message}`) }}</div>
          <v-btn
            v-if="failure.retry"
            class="mt-3"
            variant="outlined"
            size="small"
            data-testid="awb-retry"
            @click="reload"
          >
            {{ t("cargo.awbDocument.retry") }}
          </v-btn>
        </v-alert>
      </v-card>

      <v-card v-else class="pa-4" data-testid="awb-ready">
        <p class="awb-doc__hint">{{ t("cargo.awbDocument.ready") }}</p>
        <div class="awb-doc__actions">
          <v-btn
            color="primary"
            size="large"
            prepend-icon="mdi-file-pdf-box"
            :href="blobUrl"
            target="_blank"
            rel="noopener"
            data-testid="awb-open"
          >
            {{ t("cargo.awbDocument.open") }}
          </v-btn>
          <v-btn
            variant="outlined"
            prepend-icon="mdi-download"
            :href="blobUrl"
            :download="fileName"
            data-testid="awb-download"
          >
            {{ t("cargo.awbDocument.download") }}
          </v-btn>
        </div>
        <iframe
          class="awb-doc__frame"
          :src="blobUrl"
          :title="docLabel"
          data-testid="awb-frame"
        />
      </v-card>
    </main>
  </div>
</template>

<script setup lang="ts">
/**
 * Documento AWB (MAWB, HAWB, manifest…) que llega por correo a un agente o consignatario. Sin usuario ni login: la sesión la
 * abrió el OTP del enlace (`bootstrapOtp`, tipo `awb_document`) y el BFF pide el PDF al API con el Bearer de la aplicación,
 * poniendo él el id y el OTP. Solo lectura. El PDF se baja con la cookie de la sesión y se muestra desde un blob local.
 */
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { getOtpBootstrap, onOtpSessionLost } from "@tmwe/shared-frontend/http";
import { failureKeys } from "@cargo/composables/carrierOffer";

type Phase = "loading" | "ready" | "error";
type Reason = Parameters<typeof failureKeys>[0];

const DOCS = ["mawb", "hawb", "manifest", "mawb_colli", "hawb_colli", "pouch"];

const { t } = useI18n();
const phase = ref<Phase>("loading");
const failureReason = ref<Reason>("invalid");
const failure = computed(() =>
  phase.value === "error" ? failureKeys(failureReason.value) : null,
);
const blobUrl = ref("");
const bootstrap = getOtpBootstrap();

const rawDoc = new URLSearchParams(window.location.search).get("doc") ?? "mawb";
const doc = DOCS.includes(rawDoc) ? rawDoc : "mawb";
const docLabel = computed(() => t(`cargo.awbDocument.doc_${doc}`));
const fileName = computed(() => `${doc}.pdf`);

function basePath(): string {
  return (
    (typeof window !== "undefined" && window.__TMWE_OPERATIONS__?.basePath) ||
    "/bff/v1"
  );
}

function fail(reason: Reason): void {
  failureReason.value = reason;
  phase.value = "error";
}

function reload(): void {
  window.location.reload();
}

async function load(): Promise<void> {
  phase.value = "loading";
  if (!bootstrap) return fail("unavailable");
  if (!bootstrap.ok) return fail(bootstrap.reason);
  try {
    const res = await fetch(
      `${basePath()}/api_awb_documents_b2b?type=${encodeURIComponent(doc)}&format=pdf`,
      {
        credentials: "same-origin",
        headers: { Accept: "application/pdf" },
      },
    );
    if (res.status >= 500) return fail("unavailable");
    // Cualquier otra respuesta que no sea el PDF (denegado, no existe, tipo sin documento): el mismo texto.
    if (
      !res.ok ||
      !(res.headers.get("Content-Type") ?? "").includes("application/pdf")
    )
      return fail("not_found");
    blobUrl.value = URL.createObjectURL(await res.blob());
    phase.value = "ready";
  } catch {
    fail("unavailable");
  }
}

onMounted(() => {
  onOtpSessionLost(() => fail("session_lost"));
  void load();
});
onBeforeUnmount(() => {
  if (blobUrl.value) URL.revokeObjectURL(blobUrl.value);
  onOtpSessionLost(null);
});
</script>

<style scoped lang="scss">
.awb-doc {
  min-height: 100%;
  padding-bottom: 48px;
}
.awb-doc__wrap {
  max-width: 720px;
  margin: 0 auto;
  padding: 0 16px;
}
.awb-doc__hero {
  padding: 20px 0 12px;
}
.awb-doc__title {
  font-size: 1.35rem;
  font-weight: 600;
}
.awb-doc__sub,
.awb-doc__hint {
  color: rgba(var(--v-theme-on-surface), 0.65);
}
.awb-doc__alert-title {
  font-weight: 600;
  margin-bottom: 4px;
}
.awb-doc__actions {
  display: grid;
  gap: 8px;
  margin: 12px 0;
}
.awb-doc__frame {
  width: 100%;
  height: 70vh;
  border: 1px solid rgba(var(--v-theme-on-surface), 0.12);
  border-radius: 4px;
}
</style>
