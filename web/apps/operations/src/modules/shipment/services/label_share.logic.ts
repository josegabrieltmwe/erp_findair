/**
 * Sondeo del envío masivo de etiquetas (AWB) o LDV por correo en segundo plano:
 *   POST api_courier_label_email_bulk {…, async:1} → {queued, job_id}
 *   GET  api_courier_label_email_bulk?job_id=N     → {job:{status, progress_*, result:{applied, skipped}}}
 * El envío tarda lo que tarde el worker (pintado de las etiquetas que falten + correos): la pantalla no espera en la
 * petición, consulta el avance con intervalos crecientes para no cargar el servidor cuando va justo.
 */

export interface LabelShareJob {
  status: "pending" | "running" | "done" | "failed";
  progress_done: number;
  progress_total: number;
  error_msg?: string | null;
  result?: {
    total?: number;
    applied?: number[];
    skipped?: Array<{ id: number; reason: string }>;
  } | null;
}

export interface LabelSharePollResult {
  applied: number[];
  skipped: Array<{ id: number; reason: string }>;
}

export class LabelShareJobError extends Error {
  constructor(
    public readonly kind: "failed" | "not_found" | "lost" | "timeout",
    message: string,
    public readonly jobId = 0,
  ) {
    super(message);
    this.name = "LabelShareJobError";
  }
}

/** Espera entre consultas: rápida al principio (lo habitual es que ya esté listo) y creciente hasta un tope. */
export function pollDelayMs(attempt: number): number {
  const steps = [400, 600, 1000, 1500, 2000];
  return attempt < steps.length ? steps[attempt] : 3000;
}

export interface LabelSharePollDeps {
  status: (jobId: number) => Promise<LabelShareJob>;
  sleep: (ms: number) => Promise<void>;
  onProgress?: (done: number, total: number) => void;
  /** Consultas fallidas seguidas (red/5xx) que se toleran antes de darlo por perdido. */
  maxPollFailures?: number;
  /** Tope total de espera; pasado, el envío sigue en el servidor pero la pantalla deja de esperar. */
  maxWaitMs?: number;
}

type AnyErr = { status?: number } | null;

export async function pollLabelShareJob(
  jobId: number,
  deps: LabelSharePollDeps,
): Promise<LabelSharePollResult> {
  const maxFail = deps.maxPollFailures ?? 30;
  const maxWait = deps.maxWaitMs ?? 20 * 60 * 1000;
  let failures = 0;
  let waited = 0;
  let attempt = 0;
  for (;;) {
    let job: LabelShareJob;
    try {
      job = await deps.status(jobId);
      failures = 0;
    } catch (e) {
      const status = (e as AnyErr)?.status;
      if (status === 404) {
        throw new LabelShareJobError("not_found", "job_not_found", jobId);
      }
      if (status && status < 500 && status !== 429) throw e;
      if (++failures > maxFail) {
        throw new LabelShareJobError("lost", "poll", jobId);
      }
      const ms = pollDelayMs(attempt++);
      waited += ms;
      await deps.sleep(ms);
      continue;
    }
    if (job.status === "done") {
      return {
        applied: (job.result?.applied ?? []).map(Number),
        skipped: job.result?.skipped ?? [],
      };
    }
    if (job.status === "failed") {
      throw new LabelShareJobError(
        "failed",
        job.error_msg || "job_failed",
        jobId,
      );
    }
    deps.onProgress?.(job.progress_done, job.progress_total);
    if (waited >= maxWait) {
      throw new LabelShareJobError("timeout", "timeout", jobId);
    }
    const ms = pollDelayMs(attempt++);
    waited += ms;
    await deps.sleep(ms);
  }
}
