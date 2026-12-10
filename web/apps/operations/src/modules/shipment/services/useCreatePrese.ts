/** Estado del modal «Crear presas»: confirmación, ejecución secuencial, cancelación y reintento manual. */
import { computed, getCurrentInstance, onBeforeUnmount, ref } from "vue";
import { userError } from "@shared/utils/apiError";
import { labelsService } from "./labels.service";
import {
  buildRows,
  canRetry,
  idsForSender,
  runnable,
  runOne,
  runSequential,
  summarize,
  type FailureInfo,
  type LabelResponse,
  type PreseCandidate,
  type PreseRow,
  type RunDeps,
} from "./createPrese.logic";

type Translator = {
  t: (key: string, named?: Record<string, unknown>) => string;
  te: (key: string) => boolean;
};

export type CreatePresePhase = "confirm" | "running" | "done";

export function useCreatePrese(
  i18n: Translator,
  generate: (id: number) => Promise<LabelResponse> = defaultGenerate,
) {
  const phase = ref<CreatePresePhase>("confirm");
  const rows = ref<PreseRow[]>([]);
  const confirmed = ref(false);
  const cancelRequested = ref(false);

  const toRun = computed(() => runnable(rows.value));
  const finished = computed(
    () =>
      rows.value.filter((r) =>
        [
          "created",
          "label_no_pickup",
          "already",
          "error",
          "cancelled",
        ].includes(r.state),
      ).length,
  );
  const total = computed(
    () => rows.value.filter((r) => r.state !== "excluded").length,
  );
  const summary = computed(() => summarize(rows.value));
  const senderIds = computed(() => idsForSender(rows.value));
  const startable = computed(
    () =>
      phase.value === "confirm" && confirmed.value && toRun.value.length > 0,
  );

  const hasWindow = typeof window !== "undefined";

  function guard(e: BeforeUnloadEvent): void {
    e.preventDefault();
    e.returnValue = "";
  }

  function describeError(e: unknown): FailureInfo {
    const u = userError(e, i18n, "Error");
    return { status: u.status, code: u.code, message: u.message };
  }

  function deps(onUpdate: (r: PreseRow) => void): RunDeps {
    return {
      generate,
      describeError,
      shouldCancel: () => cancelRequested.value,
      onUpdate,
    };
  }

  function init(candidates: PreseCandidate[]): void {
    rows.value = buildRows(candidates);
    phase.value = "confirm";
    confirmed.value = false;
    cancelRequested.value = false;
  }

  /** Reemplaza la fila por una copia para que Vue pinte el cambio de estado. */
  function replace(r: PreseRow): void {
    const i = rows.value.findIndex((x) => x.id === r.id);
    if (i >= 0) rows.value[i] = { ...r };
  }

  async function start(): Promise<void> {
    if (!startable.value) return;
    phase.value = "running";
    cancelRequested.value = false;
    if (hasWindow) window.addEventListener("beforeunload", guard);
    try {
      // Se opera sobre copias planas: el estado reactivo se actualiza en onUpdate.
      const work = rows.value.map((r) => ({ ...r }));
      await runSequential(
        work,
        deps((r) => replace(r)),
      );
    } finally {
      if (hasWindow) window.removeEventListener("beforeunload", guard);
      phase.value = "done";
    }
  }

  function cancel(): void {
    cancelRequested.value = true;
  }

  /** Reintento MANUAL de una fila fallida sin etiqueta (nunca automático). */
  async function retry(id: number): Promise<void> {
    const r = rows.value.find((x) => x.id === id);
    if (!r || !canRetry(r) || phase.value !== "done") return;
    phase.value = "running";
    if (hasWindow) window.addEventListener("beforeunload", guard);
    try {
      await runOne(
        { ...r },
        deps((x) => replace(x)),
      );
    } finally {
      if (hasWindow) window.removeEventListener("beforeunload", guard);
      phase.value = "done";
    }
  }

  if (getCurrentInstance()) {
    onBeforeUnmount(() => {
      if (hasWindow) window.removeEventListener("beforeunload", guard);
    });
  }

  return {
    phase,
    rows,
    confirmed,
    cancelRequested,
    finished,
    total,
    summary,
    senderIds,
    startable,
    init,
    start,
    cancel,
    retry,
    canRetry,
  };
}

/**
 * Una llamada a `full_shipment_label_generator` sin opciones que escriban en el envío: ni `force_courier` ni
 * `auto_select_fornitore` (los decide el servidor con la regla de la presa del proveedor). Una respuesta 200 con
 * `success:false` (contrato antiguo) se trata como fallo para conservar su mensaje.
 */
async function defaultGenerate(id: number): Promise<LabelResponse> {
  const r = await labelsService.generateCourierLabel(id, {
    force_courier: false,
    convert_to_jpg: false,
    auto_select_fornitore: false,
  });
  if (r && r.success === false) throw r;
  return r as LabelResponse;
}
