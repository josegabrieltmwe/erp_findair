/**
 * Emisión mensual en segundo plano (sin Vue ni red): encola el trabajo y consulta su progreso.
 *
 * Por qué: la emisión síncrona dependía de que ninguna capa cortara la espera (el 09/12 un lote de 25 clientes tardó
 * 155 s, el BFF cortó a los 120 s y la pantalla quedó "incierta" aunque el servidor había facturado). Ahora el POST solo
 * encola (async=1) y devuelve el job_id; el estado vive en el servidor y se lee con GET ?job_id=.
 *
 * Reglas de seguridad:
 *  - encolar es seguro de repetir: el servidor admite un solo trabajo activo por emisor y periodo y, si ya hay uno,
 *    responde 409 BILLING_JOB_ALREADY_RUNNING con su job_id; aquí se adopta ese trabajo en vez de duplicarlo;
 *  - consultar el estado es de solo lectura: un fallo de red al consultar se reintenta, no se declara "incierto";
 *  - solo es incierto lo que de verdad no se puede saber: no poder encolar tras varios intentos, perder el contacto
 *    durante demasiado tiempo, o un trabajo que terminó en `failed`.
 */
import type { EmitResponse } from "./monthlyBilling.service";

/** Tamaño de tanda con que el servidor recorre los clientes (Invoice_Batch_Job_Handler::CHUNK_SIZE). */
export const JOB_CHUNK_SIZE = 10;

export interface EmitJobStatus {
  status: string; // pending | running | done | failed
  progress_done: number;
  progress_total: number;
  errors: number;
  result:
    | (EmitResponse & {
        processed?: number;
        not_processed?: number;
        aborted?: string;
      })
    | null;
  error_msg: string | null;
}

export interface EmitJobDeps {
  /** Encola; devuelve el job_id. Lanza ApiError (status/errorCode/payload) si el servidor responde error. */
  enqueue: () => Promise<number>;
  status: (jobId: number) => Promise<EmitJobStatus>;
  sleep: (ms: number) => Promise<void>;
  onJob?: (jobId: number) => void;
  onProgress?: (done: number, total: number) => void;
  pollMs?: number;
  /** Fallos de consulta seguidos tolerados antes de dar el estado por desconocido. */
  maxPollFailures?: number;
  enqueueAttempts?: number;
}

export type EmitJobResult = EmitResponse & {
  not_processed?: number;
  aborted?: string;
  jobId: number;
};

/** job_id de la respuesta 409 (el cuerpo de error del BFF lo trae en `error.details` o en la raíz). */
export function runningJobId(e: unknown): number {
  const err = e as {
    status?: number;
    errorCode?: string;
    payload?: unknown;
  } | null;
  if (err?.status !== 409 || err.errorCode !== "BILLING_JOB_ALREADY_RUNNING")
    return 0;
  const p = (err.payload ?? {}) as {
    error?: { details?: { job_id?: unknown } };
    details?: { job_id?: unknown };
    job_id?: unknown;
  };
  return (
    Number(p.error?.details?.job_id ?? p.details?.job_id ?? p.job_id ?? 0) || 0
  );
}

/** Error sin status: lo clasifica como "incierto" (ver monthlyBatching.classifyBatchFailure). */
function uncertain(message: string): Error {
  return new Error(message);
}

export async function runEmitJob(
  deps: EmitJobDeps,
  attachTo?: number,
): Promise<EmitJobResult> {
  const pollMs = deps.pollMs ?? 2000;
  const maxFail = deps.maxPollFailures ?? 45;
  const attempts = deps.enqueueAttempts ?? 3;

  let jobId = attachTo ?? 0;
  for (let i = 0; jobId <= 0; i++) {
    try {
      jobId = await deps.enqueue();
    } catch (e) {
      const running = runningJobId(e);
      if (running > 0) {
        jobId = running;
        break;
      }
      const status = (e as { status?: number } | null)?.status;
      // Un 4xx es un rechazo cierto (nada encolado): se propaga tal cual. Corte o 5xx: se repite (es seguro).
      if (status && status < 500) throw e;
      if (i + 1 >= attempts) throw uncertain("enqueue");
      await deps.sleep(pollMs);
    }
  }
  deps.onJob?.(jobId);

  let failures = 0;
  for (;;) {
    let job: EmitJobStatus;
    try {
      job = await deps.status(jobId);
      failures = 0;
    } catch (e) {
      const status = (e as { status?: number } | null)?.status;
      if (status === 404) throw uncertain("job_not_found");
      if (status && status < 500 && status !== 429) throw e;
      if (++failures > maxFail) throw uncertain("poll");
      await deps.sleep(pollMs);
      continue;
    }
    if (job.status === "done") {
      const r = job.result ?? ({} as NonNullable<EmitJobStatus["result"]>);
      return {
        generated: r.generated ?? [],
        errors: r.errors ?? [],
        skipped: r.skipped ?? [],
        summary: r.summary,
        warnings: r.warnings ?? [],
        not_processed: r.not_processed,
        aborted: r.aborted,
        jobId,
      };
    }
    if (job.status === "failed") throw uncertain(job.error_msg || "job_failed");
    deps.onProgress?.(job.progress_done, job.progress_total);
    await deps.sleep(pollMs);
  }
}
