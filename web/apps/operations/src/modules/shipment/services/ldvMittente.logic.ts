/**
 * Envío por lotes de la etiqueta (LDV) al remitente (sin Vue ni red).
 *
 * La etiqueta es lo que el remitente pega en la carga para que la recogida funcione: solo se envía con la presa
 * confirmada (el API devuelve `ready`/`reason` en la vista previa y vuelve a comprobarlo al enviar). El operador
 * confirma el destinatario de cada envío y puede añadir copias.
 *
 * Mismo criterio de trabajo en segundo plano que la importación de la libreta: encolar es seguro de repetir (409 con
 * el job_id activo → se adopta), consultar es de solo lectura (fallo de red → reintento; 404 o failed → se propaga
 * con el job_id para no perder el estado en pantalla).
 */

export interface LdvContact {
  id: number;
  name: string;
  role: string;
  email: string;
}

export interface LdvPreviewItem {
  id: number;
  ready: boolean;
  reason: string | null;
  to: string;
  already_sent_at: string | null;
  id_cliente?: number;
}

export interface LdvPreview {
  items: LdvPreviewItem[];
  contacts: Record<string, LdvContact[]>;
}

export interface LdvRow {
  id: number;
  idCliente: number;
  ready: boolean;
  reason: string | null;
  alreadySentAt: string | null;
  to: string[];
}

export interface LdvJobStatus {
  status: "pending" | "running" | "done" | "failed";
  progress_done: number;
  progress_total: number;
  error_msg?: string | null;
  result?: LdvJobResult | null;
}

export interface LdvJobResult {
  total?: number;
  applied?: { id: number; sent_to: string }[];
  skipped?: { id: number; reason: string }[];
}

export interface LdvSendResult {
  applied: { id: number; sent_to: string }[];
  skipped: { id: number; reason: string }[];
  jobId: number;
}

export class LdvJobError extends Error {
  constructor(
    public readonly kind: "failed" | "not_found" | "lost" | "not_queued",
    message: string,
    public readonly jobId = 0,
  ) {
    super(message);
    this.name = "LdvJobError";
  }
}

const EMAIL_RE = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/;

export function isValidEmail(v: string): boolean {
  return EMAIL_RE.test(v.trim());
}

/** Direcciones únicas (sin distinguir mayúsculas), en el orden en que llegan; admite listas separadas por , ; o espacios. */
export function normalizeEmails(values: readonly string[]): string[] {
  const out = new Map<string, string>();
  for (const v of values) {
    for (const part of String(v ?? "").split(/[\s,;]+/)) {
      const e = part.trim();
      if (e !== "" && !out.has(e.toLowerCase())) out.set(e.toLowerCase(), e);
    }
  }
  return [...out.values()];
}

/** Filas de la tabla a partir de la vista previa: destinatario propuesto prellenado. */
export function rowsFromPreview(items: readonly LdvPreviewItem[]): LdvRow[] {
  return items.map((i) => ({
    id: i.id,
    idCliente: Number(i.id_cliente ?? 0),
    ready: !!i.ready,
    reason: i.ready ? null : (i.reason ?? "NOT_FOUND"),
    alreadySentAt: i.already_sent_at ?? null,
    to: normalizeEmails([i.to ?? ""]),
  }));
}

/** Solo las filas listas se envían; las demás quedan excluidas con su motivo. */
export function includedRows(rows: readonly LdvRow[]): LdvRow[] {
  return rows.filter((r) => r.ready);
}

/** Todas las incluidas necesitan al menos un destinatario y todos válidos; CC válidos. */
export function canSend(
  rows: readonly LdvRow[],
  cc: readonly string[],
  confirmed: boolean,
): boolean {
  const inc = includedRows(rows);
  if (!confirmed || inc.length === 0) return false;
  if (!cc.every(isValidEmail)) return false;
  return inc.every((r) => r.to.length > 0 && r.to.every(isValidEmail));
}

export function buildPayload(rows: readonly LdvRow[], cc: readonly string[]) {
  return {
    items: includedRows(rows).map((r) => ({
      id: r.id,
      to: normalizeEmails(r.to),
    })),
    cc: normalizeEmails(cc),
  };
}

type AnyErr = { status?: number; details?: unknown; payload?: unknown } | null;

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

export interface LdvJobDeps {
  enqueue: () => Promise<number>;
  status: (jobId: number) => Promise<LdvJobStatus>;
  sleep: (ms: number) => Promise<void>;
  onJob?: (jobId: number) => void;
  onProgress?: (done: number, total: number) => void;
  pollMs?: number;
  maxPollFailures?: number;
}

export async function runLdvJob(
  deps: LdvJobDeps,
  attachTo = 0,
): Promise<LdvSendResult> {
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
    let job: LdvJobStatus;
    try {
      job = await deps.status(jobId);
      failures = 0;
    } catch (e) {
      const status = (e as AnyErr)?.status;
      if (status === 404)
        throw new LdvJobError("not_found", "job_not_found", jobId);
      if (status && status < 500 && status !== 429) throw e;
      if (++failures > maxFail) throw new LdvJobError("lost", "poll", jobId);
      await deps.sleep(pollMs);
      continue;
    }
    if (job.status === "done") {
      return {
        applied: job.result?.applied ?? [],
        skipped: job.result?.skipped ?? [],
        jobId,
      };
    }
    if (job.status === "failed")
      throw new LdvJobError("failed", job.error_msg || "job_failed", jobId);
    deps.onProgress?.(job.progress_done, job.progress_total);
    await deps.sleep(pollMs);
  }
}
