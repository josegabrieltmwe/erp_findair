<template>
  <div class="ri-page">
    <v-stepper
      :model-value="store.step"
      flat
      class="ri-stepper"
      :items="stepItems"
      hide-actions
    >
      <!-- Paso 1: archivo -->
      <template #[`item.1`]>
        <div class="ri-step">
          <p class="ri-hint">{{ t("bulk.rubrica.fileHint") }}</p>
          <v-file-input
            v-model="file"
            :label="t('bulk.rubrica.fileLabel')"
            accept=".csv,.xlsx,.xls"
            prepend-icon=""
            prepend-inner-icon="mdi-paperclip"
            show-size
            :loading="store.loading"
            data-test="rubrica-file"
          />
          <div class="ri-row">
            <v-spacer />
            <v-btn
              color="primary"
              :loading="store.loading"
              :disabled="!selectedFile"
              data-test="rubrica-validate"
              @click="onValidate"
            >
              {{ t("bulk.rubrica.validate") }}
            </v-btn>
          </div>
        </div>
      </template>

      <!-- Paso 2: vista previa y opciones -->
      <template #[`item.2`]>
        <div v-if="store.preview" class="ri-step">
          <div class="ri-summary">
            <v-chip color="success" label>{{
              store.preview.valid_rows
            }}</v-chip>
            <v-chip
              :color="store.preview.invalid_rows ? 'error' : 'default'"
              label
              >{{ store.preview.invalid_rows }}</v-chip
            >
            <span class="ri-muted">{{
              t("bulk.rubrica.summary", {
                valid: store.preview.valid_rows,
                invalid: store.preview.invalid_rows,
                total: store.preview.total_rows,
              })
            }}</span>
          </div>

          <div v-if="store.invalidRows.length" class="ri-block">
            <h4>{{ t("bulk.rubrica.errorsTitle") }}</h4>
            <div class="ri-table-scroll">
              <v-table density="compact">
                <thead>
                  <tr>
                    <th class="ri-col-row">{{ t("bulk.rubrica.rowCol") }}</th>
                    <th>{{ t("bulk.rubrica.messageCol") }}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="r in store.invalidRows" :key="r._row">
                    <td>{{ r._row }}</td>
                    <td>{{ rowErrors(r) }}</td>
                  </tr>
                </tbody>
              </v-table>
            </div>
          </div>

          <div class="ri-block">
            <h4>{{ t("bulk.rubrica.previewTitle") }}</h4>
            <div class="ri-table-scroll">
              <v-table density="compact">
                <thead>
                  <tr>
                    <th class="ri-col-row">{{ t("bulk.rubrica.rowCol") }}</th>
                    <th v-for="h in previewCols" :key="h">{{ h }}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="r in store.preview.preview" :key="r._row">
                    <td>{{ r._row }}</td>
                    <td v-for="h in previewCols" :key="h">{{ r[h] }}</td>
                  </tr>
                </tbody>
              </v-table>
            </div>
          </div>

          <div class="ri-block">
            <h4>{{ t("bulk.rubrica.optionsTitle") }}</h4>
            <v-select
              v-model="store.listId"
              :items="listItems"
              item-title="name"
              item-value="id"
              :label="t('bulk.rubrica.existingList')"
              clearable
              density="comfortable"
              data-test="rubrica-list"
            />
            <v-text-field
              v-if="!store.listId"
              v-model="store.newListName"
              :label="t('bulk.rubrica.newList')"
              maxlength="150"
              density="comfortable"
              data-test="rubrica-newlist"
            />
            <v-checkbox
              v-model="store.skipDuplicates"
              :label="t('bulk.rubrica.skipDuplicates')"
              hide-details
              density="comfortable"
            />
          </div>

          <div class="ri-row">
            <v-btn variant="text" @click="store.reset()">{{
              t("bulk.rubrica.back")
            }}</v-btn>
            <v-spacer />
            <v-btn
              color="primary"
              :disabled="!store.validRows.length"
              data-test="rubrica-import"
              @click="store.start()"
            >
              {{ t("bulk.rubrica.doImport", { n: store.validRows.length }) }}
            </v-btn>
          </div>
        </div>
      </template>

      <!-- Paso 3: progreso / resultado -->
      <template #[`item.3`]>
        <div class="ri-step ri-result">
          <template v-if="store.running">
            <p class="ri-result-msg">{{ t("bulk.rubrica.running") }}</p>
            <v-progress-linear
              :model-value="percent"
              :indeterminate="!store.progressTotal"
              height="14"
              rounded
              color="primary"
              style="max-width: 480px"
            />
            <p class="ri-muted">
              {{
                t("bulk.rubrica.progress", {
                  done: store.progressDone,
                  total: store.progressTotal,
                })
              }}
            </p>
            <p class="ri-muted">{{ t("bulk.rubrica.canLeave") }}</p>
          </template>

          <template v-else-if="store.failure">
            <v-icon icon="mdi-alert-circle" color="warning" size="48" />
            <p class="ri-result-msg" data-test="rubrica-failure">
              {{ failureText }}
            </p>
            <div class="ri-row">
              <v-btn
                v-if="store.failure !== 'not_found' && store.jobId > 0"
                color="primary"
                variant="tonal"
                @click="store.resume()"
                >{{ t("bulk.rubrica.retryStatus") }}</v-btn
              >
              <v-btn variant="text" @click="store.reset()">{{
                t("bulk.rubrica.startOver")
              }}</v-btn>
            </div>
          </template>

          <template v-else-if="store.result">
            <v-icon icon="mdi-check-circle" color="success" size="48" />
            <p class="ri-result-msg" data-test="rubrica-done">
              {{ t("bulk.rubrica.imported", { n: store.result.imported }) }}
            </p>
            <p class="ri-muted">
              {{ t("bulk.rubrica.duplicates", { n: store.result.duplicates }) }}
            </p>
            <p v-if="store.result.errors.length" class="ri-result-err">
              {{
                t("bulk.rubrica.importErrors", {
                  n: store.result.errors.length,
                })
              }}
              <span v-if="store.result.errors_truncated">{{
                t("bulk.rubrica.truncated")
              }}</span>
            </p>
            <div v-if="store.result.errors.length" class="ri-block ri-wide">
              <div class="ri-table-scroll">
                <v-table density="compact">
                  <thead>
                    <tr>
                      <th class="ri-col-row">{{ t("bulk.rubrica.rowCol") }}</th>
                      <th>{{ t("bulk.rubrica.messageCol") }}</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="(e, i) in store.result.errors" :key="i">
                      <td>{{ e.row }}</td>
                      <td>{{ e.error }}</td>
                    </tr>
                  </tbody>
                </v-table>
              </div>
              <v-btn
                variant="tonal"
                prepend-icon="mdi-download"
                class="mt-2"
                @click="downloadErrors"
                >{{ t("bulk.rubrica.downloadErrors") }}</v-btn
              >
            </div>
            <v-btn color="primary" variant="tonal" @click="store.reset()">{{
              t("bulk.rubrica.startOver")
            }}</v-btn>
          </template>
        </div>
      </template>
    </v-stepper>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useRubricaImportStore } from "../stores/rubricaImport.store";
import { errorsToCsv } from "../services/rubricaJob.logic";
import type { RubricaRow } from "../rubricaTypes";

const { t } = useI18n();
const store = useRubricaImportStore();

const file = ref<File | File[] | null>(null);
const selectedFile = computed<File | null>(() => {
  const f = file.value;
  return Array.isArray(f) ? (f[0] ?? null) : f;
});

const stepItems = computed(() => [
  t("bulk.rubrica.step1"),
  t("bulk.rubrica.step2"),
  t("bulk.rubrica.step3"),
]);

const previewCols = computed(() => {
  const first = store.preview?.preview?.[0];
  return first ? Object.keys(first).filter((k) => !k.startsWith("_")) : [];
});

const listItems = computed(() => store.lists);

const percent = computed(() =>
  store.progressTotal
    ? Math.min(
        100,
        Math.round((store.progressDone / store.progressTotal) * 100),
      )
    : 0,
);

const failureText = computed(() => {
  switch (store.failure) {
    case "failed":
      return t("bulk.rubrica.failed", { msg: store.failureMessage });
    case "not_found":
      return t("bulk.rubrica.notFound");
    case "lost":
      return t("bulk.rubrica.lost");
    default:
      return t("bulk.rubrica.otherError", { msg: store.failureMessage });
  }
});

function rowErrors(r: RubricaRow): string {
  const e = r._errors;
  return Array.isArray(e) ? e.join("; ") : String(e ?? "");
}

async function onValidate(): Promise<void> {
  if (selectedFile.value) await store.loadFile(selectedFile.value);
}

function downloadErrors(): void {
  const csv = errorsToCsv(store.result?.errors ?? []);
  const url = URL.createObjectURL(
    new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "rubrica_import_errors.csv";
  a.click();
  URL.revokeObjectURL(url);
}

onMounted(() => {
  void store.loadLists();
});
</script>

<style scoped>
.ri-page {
  padding: 16px 20px 40px;
}
.ri-stepper {
  background: transparent;
}
.ri-step {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 8px 0;
}
.ri-hint {
  margin: 0;
  font-size: 0.9rem;
}
.ri-muted {
  color: var(--cm-text-secondary, #64748b);
  margin: 0;
}
.ri-row {
  display: flex;
  align-items: center;
  gap: 8px;
}
.ri-summary {
  display: flex;
  align-items: center;
  gap: 8px;
}
.ri-block h4 {
  font-size: 0.95rem;
  margin: 12px 0 6px;
}
.ri-col-row {
  width: 70px;
}
.ri-table-scroll {
  max-height: 320px;
  overflow: auto;
  border: 1px solid var(--cm-line, #e2e8f0);
  border-radius: 8px;
}
.ri-result {
  align-items: center;
  text-align: center;
  padding: 32px 0;
}
.ri-wide {
  width: 100%;
  max-width: 720px;
  text-align: left;
}
.ri-result-msg {
  font-size: 1.1rem;
  font-weight: 600;
  margin: 8px 0;
}
.ri-result-err {
  color: var(--cm-text-secondary, #b45309);
  margin: 0 0 12px;
}
</style>
