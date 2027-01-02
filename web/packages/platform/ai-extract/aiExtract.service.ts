/**
 * Extracción por IA (`api_ai_extract` / `api_ai_extract_status`, tmwe_api), para prellenar una expedición
 * express o cargo a partir de texto, imagen, PDF o `.docx` — docs/plan-extraccion-ia-erp.md §2.1/§2.2.
 *
 * Contrato de ENTRADA confirmado contra `tmwe_api/docs/03-diseno/extraccion_ia_formatos/PLAN.md:22`:
 * `{text}` | `{content, mime_type, filename}` (base64 sin el prefijo `data:`), más `extraction_mode`.
 *
 * Contrato de SALIDA: no se verificó directamente contra `tmwe_api` en este cambio (sin acceso a un entorno
 * en ejecución). Los nombres de campo de abajo son la mejor hipótesis a partir de cómo los consume Findair,
 * otro cliente del mismo endpoint (`findair/frontend/v2/groups/ai/*`) — `parseResult()` es deliberadamente
 * tolerante (varias claves candidatas) para no romperse por un nombre exacto distinto, pero **hay que
 * confirmar el contrato real en sandbox (fase C2 del plan) antes de dar esta pieza por probada**.
 */
import { http } from "../anagrafiche/services/http";
import { awaitQueued } from "../async/awaitQueued";
import { withPollRetry } from "../services/pollRetry";

export type AiExtractMode = "express" | "cargo";

export interface AiExtractFileInput {
  /** Base64 sin el prefijo `data:...;base64,`. */
  content: string;
  mimeType: string;
  filename: string;
}

/**
 * Varios ficheros: `single` = todos son UNA expedición (el API los combina en una sola llamada a la IA);
 * `per_file` = una por fichero (el comportamiento histórico del API). Ver tmwe_api
 * docs/03-diseno/extraccion_ia_multiarchivo/PLAN.md.
 */
export type AiExtractGrouping = "single" | "per_file";

export interface AiExtractInput {
  mode: AiExtractMode;
  /** Texto pegado por el usuario. Mutuamente excluyente con `file` y `files` (solo una entrada por extracción). */
  text?: string;
  file?: AiExtractFileInput;
  /** Varios ficheros de una misma extracción; con 2 o más se envía `grouping` (por defecto `single`). */
  files?: AiExtractFileInput[];
  grouping?: AiExtractGrouping;
  /** Si se aborta (p. ej. el usuario sale del chat), se deja de hacer polling; no cancela el job en el backend. */
  signal?: AbortSignal;
}

export interface AiExtractResult {
  /** Campos extraídos, forma libre (no tipada: cada módulo interpreta lo que le interesa). */
  extracted: Record<string, unknown>;
  confidence?: number;
  warnings: string[];
  missingFields: string[];
  /** Cuántos ficheros entraron en `extracted` (1 si el API no combinó) y cuántos se enviaron. */
  filesUsed?: number;
  filesTotal?: number;
  /** Lo que hizo el API con varios ficheros (`metadata.grouping.applied`). */
  groupingApplied?: AiExtractGrouping;
}

/** Resultado de un fichero cuando se pide `per_file`: o sus campos o el motivo del fallo. */
export interface AiExtractFileOutcome {
  /** Posición del fichero en la lista enviada. */
  index: number;
  filename: string;
  result?: AiExtractResult;
  error?: string;
}

export interface AiExtractPerFileInput {
  mode: AiExtractMode;
  files: AiExtractFileInput[];
  signal?: AbortSignal;
}

export type AiExtractErrorKind =
  | "budget_exhausted" // 429: presupuesto de IA (feature=extract) agotado
  | "unavailable" // 503/504: worker sin consumidor o tiempo agotado
  | "no_data" // 200/done sin nada útil que extraer
  | "unknown";

export class AiExtractError extends Error {
  constructor(
    message: string,
    readonly kind: AiExtractErrorKind,
  ) {
    super(message);
    this.name = "AiExtractError";
  }
}

interface AiExtractQueued {
  status: "waiting";
  request_id: number;
  poll_after_ms?: number;
}

interface AiExtractState {
  status: string;
  request_id: number;
  result?: unknown;
  error?: { code?: string; message?: string };
  poll_after_ms?: number;
}

/** Mismo orden de magnitud que el chat (COPILOT_ASYNC), pero más corto: aquí no hay conversación que seguir. */
// El API da 6-10 min a una extracción (se encola aunque el worker de IA se esté reiniciando): la ventana de sondeo
// cubre el plazo mínimo (330 s + 30 s) con margen; si el API la da por caducada responde `expired` antes.
const TIMEOUT_MESSAGE = "La extracción no terminó a tiempo.";
const POLL = { maxDurationMs: 6.5 * 60_000, defaultPollMs: 1000, minPollMs: 300 };

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function isQueued(v: unknown): v is AiExtractQueued {
  const r = v as Partial<AiExtractQueued> | null;
  return !!r && r.status === "waiting" && typeof r.request_id === "number";
}

function firstRecord(r: Record<string, unknown>, keys: string[]): Record<string, unknown> {
  for (const k of keys) {
    if (isRecord(r[k])) return r[k] as Record<string, unknown>;
  }
  return {};
}

function firstStringArray(r: Record<string, unknown>, keys: string[]): string[] {
  for (const k of keys) {
    const v = r[k];
    if (Array.isArray(v)) return v.filter((x): x is string => typeof x === "string");
  }
  return [];
}

function confidenceOf(v: unknown): number | undefined {
  if (typeof v === "number") return v;
  if (isRecord(v) && typeof v.overall === "number") return v.overall;
  return undefined;
}

function warningTexts(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return v
    .map((w) => (typeof w === "string" ? w : isRecord(w) && typeof w.message === "string" ? w.message : ""))
    .filter(Boolean);
}

/**
 * Cuerpo de `api_ai_extract` (`{success, data:{extracted_data, confidence, warnings, missing_fields}, metadata}`) o,
 * por tolerancia, la forma plana de antes (`{extracted_data, confidence, ...}`). Si el API devolvió un resultado por
 * fichero (`data.results[]`, no combinó), se usa el primero con datos y `filesUsed` lo dice.
 */
function parseResult(raw: unknown, filesTotal = 1): AiExtractResult {
  const r = isRecord(raw) ? raw : {};
  const d = isRecord(r.data) ? r.data : r;
  const meta = isRecord(r.metadata) ? r.metadata : {};

  let source: Record<string, unknown> = d;
  let extracted = firstRecord(d, ["extracted_data", "fields", "mapped_data"]);
  if (Object.keys(extracted).length === 0 && Array.isArray(d.results)) {
    const first = d.results.find(
      (x): x is Record<string, unknown> => isRecord(x) && x.status === "success" && isRecord(x.extracted_data),
    );
    if (first) {
      source = first;
      extracted = first.extracted_data as Record<string, unknown>;
    }
  }
  if (Object.keys(extracted).length === 0) {
    throw new AiExtractError("La extracción no devolvió ningún campo utilizable.", "no_data");
  }
  const grouping = isRecord(meta.grouping) ? meta.grouping.applied : undefined;
  const combined = grouping === "single";
  return {
    extracted,
    confidence: confidenceOf(source.confidence) ?? confidenceOf(source.score),
    warnings: warningTexts(source.warnings),
    missingFields: firstStringArray(source, ["missing_fields", "missing"]),
    filesUsed: combined && typeof meta.files_used === "number" ? meta.files_used : 1,
    filesTotal,
    groupingApplied: grouping === "single" || grouping === "per_file" ? grouping : undefined,
  };
}

/** Clasifica un error de red/HTTP del cliente `http` compartido en un ApiExtractErrorKind conocido. */
function classify(e: unknown): AiExtractError {
  const status = (e as { status?: unknown })?.status;
  if (status === 429) {
    return new AiExtractError(
      "Se ha agotado el presupuesto de IA para extracción.",
      "budget_exhausted",
    );
  }
  if (status === 503 || status === 504) {
    return new AiExtractError(
      "El servicio de extracción no está disponible. Inténtalo de nuevo en unos minutos.",
      "unavailable",
    );
  }
  return new AiExtractError(
    e instanceof Error ? e.message : "No se pudo extraer el documento.",
    "unknown",
  );
}

function abortError(): Error {
  const e = new Error("Aborted");
  e.name = "AbortError";
  return e;
}

async function awaitExtraction(queued: AiExtractQueued, signal?: AbortSignal): Promise<unknown> {
  // Cada respuesta va como `{data}` para que awaitQueued no confunda el resultado con otra espera.
  type Step = { data?: unknown; result?: unknown };
  const waiting = (request_id: number, ms?: number): Step => ({
    data: { status: "waiting", request_id, poll_after_ms: Math.max(POLL.minPollMs, ms ?? POLL.defaultPollMs) },
  });
  const poll = async (request_id: number): Promise<Step> => {
    const st = await withPollRetry(
      () =>
        http<AiExtractState>("/api_ai_extract_status", {
          method: "GET",
          query: { request_id },
          signal,
          ...({ inlineErrors: true } as Record<string, unknown>),
        }),
      signal,
    );
    if (st.status === "done") return { data: null, result: st.result };
    // tmwe_api responde "waiting" mientras la extracción sigue en curso ("running" se acepta por compatibilidad).
    if (st.status !== "waiting" && st.status !== "running") {
      throw new AiExtractError(st.error?.message ?? "La extracción no terminó correctamente.", "unavailable");
    }
    return waiting(request_id, st.poll_after_ms);
  };
  const last = await awaitQueued<Step>(waiting(queued.request_id, queued.poll_after_ms), poll, POLL.maxDurationMs, {
    signal,
    // Una extracción no se cancela en el API: solo se deja de esperar.
    cancel: () => Promise.resolve(),
    timeoutMessage: TIMEOUT_MESSAGE,
  }).catch((e: unknown) => {
    if (e instanceof Error && e.message === TIMEOUT_MESSAGE) throw new AiExtractError(e.message, "unavailable");
    throw e;
  });
  return last.result;
}

/** Envía la petición, sondea si el API la encola y devuelve el cuerpo final (sin interpretarlo). */
async function requestExtraction(body: Record<string, unknown>, signal?: AbortSignal): Promise<unknown> {
  const first = await http<unknown>("/api_ai_extract", { method: "POST", body, signal });
  return isQueued(first) ? await awaitExtraction(first, signal) : first;
}

function toWire(f: AiExtractFileInput): Record<string, string> {
  return { content: f.content, mime_type: f.mimeType, filename: f.filename };
}

function rethrow(e: unknown): never {
  if (e instanceof AiExtractError) throw e;
  if ((e as { name?: unknown })?.name === "AbortError") throw e;
  throw classify(e);
}

/**
 * Extrae campos de expedición de un texto o de un fichero (imagen/PDF/docx ya en base64).
 * Nunca escribe nada: solo devuelve campos para que quien llama decida qué hacer con ellos.
 */
export async function extractShipment(input: AiExtractInput): Promise<AiExtractResult> {
  const body: Record<string, unknown> = { extraction_mode: input.mode, async: true };
  const files = input.files ?? [];
  let filesTotal = 1;
  if (files.length > 1) {
    // Varios ficheros: una sola expedición salvo que se pida otra cosa.
    body.files = files.map(toWire);
    body.grouping = input.grouping ?? "single";
    filesTotal = files.length;
  } else if (files.length === 1 || input.file) {
    const f = files[0] ?? (input.file as AiExtractFileInput);
    body.content = f.content;
    body.mime_type = f.mimeType;
    body.filename = f.filename;
  } else if (input.text) {
    body.text = input.text;
  } else {
    throw new AiExtractError("Nada que extraer: falta texto o fichero.", "no_data");
  }

  try {
    return parseResult(await requestExtraction(body, input.signal), filesTotal);
  } catch (e) {
    return rethrow(e);
  }
}

/**
 * Varios ficheros, cada uno su propia expedición (`grouping: "per_file"`): devuelve un resultado por fichero, en el
 * orden enviado. Un fichero que falla no tumba a los demás: su entrada lleva `error`. Si el API no devuelve la lista
 * por fichero (`data.results[]`) es un error, no se adivina a qué fichero pertenece lo recibido.
 */
export async function extractPerFile(input: AiExtractPerFileInput): Promise<AiExtractFileOutcome[]> {
  if (input.files.length < 2) {
    throw new AiExtractError("«Una por fichero» necesita al menos dos ficheros.", "no_data");
  }
  const body: Record<string, unknown> = {
    extraction_mode: input.mode,
    async: true,
    files: input.files.map(toWire),
    grouping: "per_file",
  };
  try {
    const raw = await requestExtraction(body, input.signal);
    const r = isRecord(raw) ? raw : {};
    const d = isRecord(r.data) ? r.data : r;
    if (!Array.isArray(d.results)) {
      throw new AiExtractError("La extracción no devolvió un resultado por fichero.", "no_data");
    }
    const entries = d.results.filter(isRecord);
    return input.files.map((file, index): AiExtractFileOutcome => {
      // `file_index` es la posición enviada; sin él se asume el mismo orden.
      const entry = entries.find((e) => e.file_index === index) ?? entries[index];
      if (!entry) return { index, filename: file.filename, error: "Sin resultado para este fichero." };
      if (entry.status !== "success") {
        const err = isRecord(entry.error) && typeof entry.error.message === "string" ? entry.error.message : "";
        return { index, filename: file.filename, error: err || "No se pudo leer este fichero." };
      }
      try {
        return { index, filename: file.filename, result: parseResult(entry) };
      } catch {
        return { index, filename: file.filename, error: "No se encontró ningún dato utilizable en este fichero." };
      }
    });
  } catch (e) {
    return rethrow(e);
  }
}
