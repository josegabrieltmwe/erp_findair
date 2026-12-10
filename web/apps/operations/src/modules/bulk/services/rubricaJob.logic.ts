/**
 * Importación de la libreta en segundo plano (sin Vue ni red): encola y consulta el progreso.
 * Mismo criterio que invoicing/emitJob.logic:
 *  - encolar es seguro de repetir: con un trabajo activo el API responde 409 (RUBRICA_IMPORT_ALREADY_RUNNING) con su
 *    job_id y aquí se adopta en vez de duplicar;
 *  - consultar es de solo lectura: un fallo de red se reintenta; un 404 (trabajo ajeno o purgado) o `failed` se
 *    propagan como RubricaJobError con el job_id para no perder el estado en pantalla.
 */
import type { RubricaImportResult, RubricaJobStatus } from "../rubricaTypes";

export class RubricaJobError extends Error {
  constructor(
    public readonly kind: "failed" | "not_found" | "lost" | "not_queued",
    message: string,
    public readonly jobId = 0,
  ) {
    super(message);
    this.name = "RubricaJobError";
  }
}

export interface RubricaJobDeps {
  enqueue: () => Promise<number>;
  status: (jobId: number) => Promise<RubricaJobStatus>;
  sleep: (ms: number) => Promise<void>;
  onJob?: (jobId: number) => void;
  onProgress?: (done: number, total: number) => void;
  pollMs?: number;
  maxPollFailures?: number;
}

type AnyErr = {
  status?: number;
  code?: string;
  errorCode?: string;
  details?: unknown;
  payload?: unknown;
} | null;

/** job_id de un 409 (el cuerpo viene en `details` o `payload`, con el id en la raíz o en `error.details`). */
export function runningJobId(e: unknown): number {
  const err = e as AnyErr;
  if (err?.status !== 409) return 0;
  const p = (err.details ?? err.payload ?? {}) as {
    error?: { details?: { job_id?: unknown } };
    details?: { job_id?: unknown };
    job_id?: unknown;
  };
  return (
    Number(p.error?.details?.job_id ?? p.details?.job_id ?? p.job_id ?? 0) || 0
  );
}

export async function runRubricaJob(
  deps: RubricaJobDeps,
  attachTo = 0,
): Promise<RubricaImportResult & { jobId: number }> {
  const pollMs = deps.pollMs ?? 2000;
  const maxFail = deps.maxPollFailures ?? 45;

  let jobId = attachTo;
  if (jobId <= 0) {
    try {
      jobId = await deps.enqueue();
    } catch (e) {
      const running = runningJobId(e);
      if (running <= 0) throw e;
      jobId = running;
    }
  }
  deps.onJob?.(jobId);

  let failures = 0;
  for (;;) {
    let job: RubricaJobStatus;
    try {
      job = await deps.status(jobId);
      failures = 0;
    } catch (e) {
      const status = (e as AnyErr)?.status;
      if (status === 404)
        throw new RubricaJobError("not_found", "job_not_found", jobId);
      if (status && status < 500 && status !== 429) throw e;
      if (++failures > maxFail)
        throw new RubricaJobError("lost", "poll", jobId);
      await deps.sleep(pollMs);
      continue;
    }
    if (job.status === "done") {
      const r = job.result ?? ({} as Partial<RubricaImportResult>);
      return {
        total: r.total,
        imported: r.imported ?? 0,
        duplicates: r.duplicates ?? 0,
        errors: r.errors ?? [],
        errors_truncated: r.errors_truncated,
        list_id: r.list_id,
        list_added: r.list_added,
        jobId,
      };
    }
    if (job.status === "failed")
      throw new RubricaJobError("failed", job.error_msg || "job_failed", jobId);
    deps.onProgress?.(job.progress_done, job.progress_total);
    await deps.sleep(pollMs);
  }
}

/** Informe CSV de las filas con error (se descarga en el navegador). */
export function errorsToCsv(errors: { row: number; error: string }[]): string {
  const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
  return ["row,error", ...errors.map((e) => `${e.row},${esc(e.error)}`)].join(
    "\r\n",
  );
}
