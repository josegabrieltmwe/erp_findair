/**
 * Store del asistente «Importar libreta de direcciones». Pasos: 1 archivo, 2 vista previa y opciones, 3 progreso /
 * resultado. El estado del trabajo en curso (jobId) vive aquí, así un fallo de red o un 404 no pierde lo ya
 * mostrado y se puede reanudar con `resume()`.
 */
import { defineStore } from "pinia";
import { ref, computed } from "vue";
import {
  fileToBase64,
  rubricaImportService,
} from "../services/rubricaImport.service";
import { runRubricaJob, RubricaJobError } from "../services/rubricaJob.logic";
import type {
  RubricaImportResult,
  RubricaList,
  RubricaPreviewResult,
  RubricaRow,
} from "../rubricaTypes";

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export type RubricaFailure = "failed" | "not_found" | "lost" | "other" | null;

export const useRubricaImportStore = defineStore("rubricaImport", () => {
  const step = ref(1);
  const fileName = ref("");
  const preview = ref<RubricaPreviewResult | null>(null);
  const lists = ref<RubricaList[]>([]);

  const listId = ref<number | null>(null);
  const newListName = ref("");
  const skipDuplicates = ref(true);

  const loading = ref(false);
  const running = ref(false);
  const jobId = ref(0);
  const progressDone = ref(0);
  const progressTotal = ref(0);
  const result = ref<RubricaImportResult | null>(null);
  const failure = ref<RubricaFailure>(null);
  const failureMessage = ref("");

  const validRows = computed<RubricaRow[]>(() =>
    (preview.value?.rows ?? []).filter((r) => r._valid),
  );
  const invalidRows = computed<RubricaRow[]>(() =>
    (preview.value?.rows ?? []).filter((r) => !r._valid),
  );

  function reset(): void {
    step.value = 1;
    fileName.value = "";
    preview.value = null;
    listId.value = null;
    newListName.value = "";
    skipDuplicates.value = true;
    jobId.value = 0;
    progressDone.value = 0;
    progressTotal.value = 0;
    result.value = null;
    failure.value = null;
    failureMessage.value = "";
  }

  async function loadLists(): Promise<void> {
    try {
      lists.value = await rubricaImportService.lists();
    } catch {
      lists.value = []; // las listas son opcionales: sin ellas se puede crear una nueva
    }
  }

  async function loadFile(file: File): Promise<void> {
    loading.value = true;
    try {
      const b64 = await fileToBase64(file);
      preview.value = await rubricaImportService.preview(b64, file.name);
      fileName.value = file.name;
      step.value = 2;
    } finally {
      loading.value = false;
    }
  }

  async function drive(attachTo: number): Promise<void> {
    running.value = true;
    failure.value = null;
    failureMessage.value = "";
    step.value = 3;
    try {
      const r = await runRubricaJob(
        {
          enqueue: () =>
            rubricaImportService.enqueue(validRows.value, {
              skip_duplicates: skipDuplicates.value,
              id_lista: listId.value ?? undefined,
              new_list_name: listId.value ? undefined : newListName.value,
            }),
          status: (id) => rubricaImportService.jobStatus(id),
          sleep,
          onJob: (id) => {
            jobId.value = id;
          },
          onProgress: (done, total) => {
            progressDone.value = done;
            progressTotal.value = total;
          },
        },
        attachTo,
      );
      result.value = r;
      progressDone.value = progressTotal.value || progressDone.value;
    } catch (e) {
      if (e instanceof RubricaJobError) {
        failure.value = e.kind === "not_queued" ? "other" : e.kind;
        failureMessage.value = e.kind === "failed" ? e.message : "";
      } else {
        failure.value = "other";
        failureMessage.value = (e as Error)?.message ?? "";
      }
    } finally {
      running.value = false;
    }
  }

  /** Lanza la importación con las filas válidas de la vista previa. */
  function start(): Promise<void> {
    if (!validRows.value.length) return Promise.resolve();
    jobId.value = 0;
    progressDone.value = 0;
    progressTotal.value = validRows.value.length;
    result.value = null;
    return drive(0);
  }

  /** Vuelve a consultar el mismo trabajo tras un corte (no encola otro). */
  function resume(): Promise<void> {
    return jobId.value > 0 ? drive(jobId.value) : start();
  }

  return {
    step,
    fileName,
    preview,
    lists,
    listId,
    newListName,
    skipDuplicates,
    loading,
    running,
    jobId,
    progressDone,
    progressTotal,
    result,
    failure,
    failureMessage,
    validRows,
    invalidRows,
    reset,
    loadLists,
    loadFile,
    start,
    resume,
  };
});
