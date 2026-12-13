import { http } from "@shared/anagrafiche/services/http";

/**
 * Plantillas de correo del motor moderno (`communication_template`).
 *
 * Backend:
 *   /api_message_templates_web   (Communication_Template_Controller) — REST
 *     GET                lista (type_code, locale, status, channel, page, limit<=200)
 *     GET  ?id=N         una plantilla (con `can_write`)
 *     GET  ?id=N&versions=1   historial de versiones
 *     POST               crear — SIEMPRE en borrador; el dueño lo asigna el servidor
 *     POST {action:"publish"|"archive"|"duplicate"|"restore", id[, version]}
 *     PUT                editar contenido (id y `expected_version` en body)
 *     DELETE ?id=N       archiva (no se borra: la historia se conserva)
 *   /api_modelli_preview_web    — POST: renderiza el texto del editor con datos
 *     de EJEMPLO y devuelve los problemas detectados. No guarda nada.
 *
 * Los nombres que usa la interfaz (`tipo`, `lingua`, `oggetto`, `html`…) se
 * conservan; este servicio los traduce a los del API (`type_code`, `locale`,
 * `subject`, `body_html`…) en `fromApi` y `toApi`.
 *
 * Idioma: el modern usa etiquetas BCP 47 (`it`, `en`, `zh-Hans`…). El
 * previsualizador y el asistente de IA siguen hablando el código de tres
 * letras del legado (`ITA`, `ENG`…): solo en esa frontera se convierte.
 *
 * Una plantilla nueva nace en BORRADOR y no se usa en ningún envío hasta que se
 * publica. Editar una PUBLICADA cambia el contenido de los envíos al guardar:
 * no hay copia intermedia (cada guardado crea una versión recuperable).
 *
 * Aislamiento: un partner solo escribe las suyas y lee además las base de
 * TMWE; lo aplica el backend (una fila ajena responde 404).
 */

export type Flag = "S" | "N";
export type Engine = "legacy" | "modern";
export type IssueSeverity = "error" | "warning" | "info";
export type TemplateStatus = "draft" | "active" | "archived";
export type TemplateChannel = "email" | "sms" | "fax" | "letter" | "none";

/** Idiomas que ofrece la plataforma, con su código de tres letras del legado. */
export const TEMPLATE_LOCALES = [
  { tag: "it", legacy: "ITA" },
  { tag: "en", legacy: "ENG" },
  { tag: "es", legacy: "SPA" },
  { tag: "fr", legacy: "FRA" },
  { tag: "de", legacy: "TED" },
  { tag: "pt", legacy: "POR" },
  { tag: "nl", legacy: "OLA" },
  { tag: "da", legacy: "DAN" },
  { tag: "ru", legacy: "RUS" },
  { tag: "ar", legacy: "ARB" },
  { tag: "zh-Hans", legacy: "CNS" },
  { tag: "vi", legacy: "VTN" },
] as const;

/** Etiqueta BCP 47 → código de tres letras del legado (para el asistente). */
export function legacyLocale(tag: string): string {
  return (
    TEMPLATE_LOCALES.find((l) => l.tag === tag)?.legacy ?? tag.toUpperCase()
  );
}

/** Fila del listado. */
export interface EmailTemplate {
  id: number;
  tipo: string;
  /** Dueño (`partner_id`); 1 = plantilla base de TMWE. */
  id_anagrafica: number;
  lingua: string;
  descriz: string | null;
  oggetto: string | null;
  channel: TemplateChannel;
  variant: string;
  mittente_msg: string | null;
  status: TemplateStatus;
  version: number;
  engine_kind: "tokens" | "twig";
  /** El llamante puede modificarla (propia; TMWE todas). */
  can_write: boolean;
  html: string | null;
}

export type EmailTemplateDetail = EmailTemplate;

/** Campos escribibles. El dueño, el estado y la versión los pone el servidor. */
export interface EmailTemplatePayload {
  tipo: string;
  lingua: string;
  /** Solo al CREAR y solo TMWE (`partner_id`). */
  id_anagrafica?: number;
  descriz?: string;
  oggetto?: string;
  html?: string;
  channel?: TemplateChannel;
  variant?: string;
  mittente_msg?: string;
}

/** Una versión guardada (más reciente primero). */
export interface TemplateVersion {
  version: number;
  oggetto: string | null;
  html: string | null;
  status: TemplateStatus;
  changed_by: number;
  changed_at: string;
  change_note: string | null;
}

/** Problema detectado en una plantilla, en lenguaje llano. */
export interface TemplateIssue {
  severity: IssueSeverity;
  code: string;
  token: string;
  message: string;
}

/** Marcador disponible para el tipo, para el panel de ayuda. */
export interface TemplateToken {
  token: string;
  label: string;
  desc: string;
  is_html: boolean;
  alias_of: string | null;
  twig: string | null;
}

export interface TemplatePreview {
  engine: Engine;
  success: boolean;
  subject: string;
  body: string;
  error: string;
  error_code: string;
  issues: TemplateIssue[];
  tokens: string[];
  available: TemplateToken[];
}

/** Acciones del asistente de IA. Siempre devuelven una SUGERENCIA. */
export type AssistAction = "draft" | "translate" | "explain" | "fix";

export interface AssistResult {
  success: boolean;
  action: AssistAction;
  /** Cuerpo sugerido. Vacío en `explain` o si el modelo no respetó el formato. */
  html: string;
  oggetto: string;
  explanation: string;
  /** false si la sugerencia usa marcadores que no existen. */
  valid: boolean;
  issues: TemplateIssue[];
  provider: string;
  model: string;
  usage: { input?: number; output?: number };
  error: string;
  error_code: string;
}

const BASE = "/api_message_templates_web";
const PREVIEW = "/api_modelli_preview_web";
const ASSIST = "/api_modelli_assist_web";
const ASSIST_STATE = "/api_modelli_assist_state";
/** Plazo de la sugerencia asíncrona (el API la da por vencida a los 120 s). */
const ASSIST_MAX_WAIT_MS = 130_000;

interface AssistQueued {
  status: "waiting";
  request_id: number;
  poll_after_ms?: number;
}

function isAssistQueued(d: unknown): d is AssistQueued {
  const r = d as Partial<AssistQueued> | null;
  return !!r && r.status === "waiting" && typeof r.request_id === "number";
}

const sleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

interface RawWrite {
  success?: boolean;
  error?: string;
  data?: unknown;
}

function assertOk(raw: RawWrite | undefined, fallback: string): void {
  if (raw?.success === false) throw new Error(raw.error || fallback);
}

/** Colapsa array / `{data}` / `{data:{items}}` en un array plano. */
function listOf<T>(raw: unknown): T[] {
  if (Array.isArray(raw)) return raw as T[];
  const d = (raw as { data?: unknown })?.data;
  if (Array.isArray(d)) return d as T[];
  const items = (d as { items?: unknown })?.items;
  return Array.isArray(items) ? (items as T[]) : [];
}

function objOf<T>(raw: unknown): T {
  const d = (raw as { data?: unknown })?.data;
  return (d ?? raw) as T;
}

type ApiRow = Record<string, unknown>;

const str = (v: unknown): string => (v == null ? "" : String(v));

/** Fila del API (`communication_template`) → forma que usa la interfaz. */
function fromApi(r: ApiRow): EmailTemplate {
  return {
    // El API devuelve los enteros como texto ("1", "6730"): se normalizan para
    // que las comparaciones estrictas (=== 1) funcionen.
    id: Number(r.id),
    tipo: str(r.type_code),
    id_anagrafica: Number(r.partner_id),
    lingua: str(r.locale),
    descriz: r.description == null ? null : str(r.description),
    oggetto: r.subject == null ? null : str(r.subject),
    channel: (str(r.channel) || "email") as TemplateChannel,
    variant: str(r.variant),
    mittente_msg: r.sender_name == null ? null : str(r.sender_name),
    status: str(r.status) as TemplateStatus,
    version: Number(r.version ?? 1),
    engine_kind: str(r.engine) === "twig" ? "twig" : "tokens",
    can_write: r.can_write === undefined ? true : Boolean(Number(r.can_write)),
    html: r.body_html == null ? null : str(r.body_html),
  };
}

/** Contenido de la interfaz → campos del API. Solo se envía lo que viene. */
function toApi(p: Partial<EmailTemplatePayload>): ApiRow {
  const out: ApiRow = {};
  if (p.tipo !== undefined) out.type_code = p.tipo;
  if (p.lingua !== undefined) out.locale = p.lingua;
  if (p.descriz !== undefined) out.description = p.descriz;
  if (p.oggetto !== undefined) out.subject = p.oggetto;
  if (p.html !== undefined) out.body_html = p.html;
  if (p.channel !== undefined) out.channel = p.channel;
  if (p.variant !== undefined) out.variant = p.variant;
  if (p.mittente_msg !== undefined) out.sender_name = p.mittente_msg;
  return out;
}

export const emailTemplatesService = {
  /**
   * Listado de plantillas visibles para el usuario (propias y base de TMWE).
   * Incluye el cuerpo, que el listado usa para etiquetar el motor.
   */
  async list(params?: {
    tipo?: string;
    lingua?: string;
    status?: TemplateStatus;
    id_anagrafica?: number;
  }): Promise<EmailTemplate[]> {
    // El API topa `limit` en 200. Se pagina hasta agotar.
    const PAGE_SIZE = 200;
    const MAX_PAGES = 25; // 5.000 filas

    const query: Record<string, unknown> = { limit: PAGE_SIZE };
    if (params?.tipo) query.type_code = params.tipo;
    if (params?.lingua) query.locale = params.lingua;
    if (params?.status) query.status = params.status;
    if (params?.id_anagrafica) query.partner_id = params.id_anagrafica;

    const out: EmailTemplate[] = [];
    for (let page = 1; page <= MAX_PAGES; page++) {
      const raw = await http<unknown>(BASE, { query: { ...query, page } });
      const chunk = listOf<ApiRow>(raw);
      out.push(...chunk.map(fromApi));
      if (chunk.length < PAGE_SIZE) break;
    }
    return out;
  },

  /** Una plantilla con su cuerpo y si puede modificarla. */
  async getById(id: number): Promise<EmailTemplateDetail> {
    const raw = await http<unknown>(BASE, { query: { id } });
    return fromApi(objOf<ApiRow>(raw));
  },

  /** Alta. Queda en BORRADOR: no se usa hasta publicarla. */
  async create(payload: EmailTemplatePayload): Promise<EmailTemplateDetail> {
    const body = toApi(payload);
    // Solo TMWE puede fijar el dueño; para un partner el servidor lo ignora.
    if (payload.id_anagrafica && payload.id_anagrafica > 1) {
      body.partner_id = payload.id_anagrafica;
    }
    const raw = await http<RawWrite>(BASE, { method: "POST", body });
    assertOk(raw, "No se pudo crear la plantilla");
    return fromApi(objOf<ApiRow>(raw));
  },

  /**
   * Guarda el contenido. Con `expectedVersion` el API rechaza (409) si otra
   * edición se adelantó, en vez de pisarla.
   */
  async update(
    id: number,
    payload: Partial<EmailTemplatePayload>,
    expectedVersion?: number,
  ): Promise<EmailTemplateDetail> {
    const body: ApiRow = { ...toApi(payload), id };
    if (expectedVersion !== undefined) body.expected_version = expectedVersion;
    const raw = await http<RawWrite>(BASE, { method: "PUT", body });
    assertOk(raw, "No se pudo guardar la plantilla");
    return fromApi(objOf<ApiRow>(raw));
  },

  /** Archiva (no borra): deja de usarse y conserva su historia. */
  async archive(id: number): Promise<EmailTemplateDetail> {
    const raw = await http<RawWrite>(BASE, {
      method: "POST",
      body: { action: "archive", id },
    });
    assertOk(raw, "No se pudo archivar la plantilla");
    return fromApi(objOf<ApiRow>(raw));
  },

  /**
   * Publica: la plantilla pasa a activa y la activa anterior de la misma
   * combinación (tipo, idioma, canal, variante) queda archivada.
   */
  async publish(id: number): Promise<EmailTemplateDetail> {
    const raw = await http<RawWrite>(BASE, {
      method: "POST",
      body: { action: "publish", id },
    });
    assertOk(raw, "No se pudo publicar la plantilla");
    return fromApi(objOf<ApiRow>(raw));
  },

  /** Historial de versiones, la más reciente primero. */
  async versions(id: number): Promise<TemplateVersion[]> {
    const raw = await http<unknown>(BASE, { query: { id, versions: 1 } });
    return listOf<ApiRow>(raw).map((r) => ({
      version: Number(r.version),
      oggetto: r.subject == null ? null : str(r.subject),
      html: r.body_html == null ? null : str(r.body_html),
      status: str(r.status) as TemplateStatus,
      changed_by: Number(r.changed_by ?? 0),
      changed_at: str(r.changed_at),
      change_note: r.change_note == null ? null : str(r.change_note),
    }));
  },

  /** Vuelve al contenido de una versión (crea una versión nueva). */
  async restore(id: number, version: number): Promise<EmailTemplateDetail> {
    const raw = await http<RawWrite>(BASE, {
      method: "POST",
      body: { action: "restore", id, version },
    });
    assertOk(raw, "No se pudo restaurar la versión");
    return fromApi(objOf<ApiRow>(raw));
  },

  /**
   * Previsualiza el texto que se está editando. No guarda: se le pasa el
   * contenido del editor tal cual, y el backend lo renderiza con datos de
   * ejemplo. Es también la vía para validar antes de guardar.
   */
  async preview(input: {
    html: string;
    oggetto?: string;
    tipo?: string;
  }): Promise<TemplatePreview> {
    const raw = await http<RawWrite>(PREVIEW, { method: "POST", body: input });
    assertOk(raw, "No se pudo generar la previsualización");
    return objOf<TemplatePreview>(raw);
  },

  /**
   * Pide una sugerencia a la IA. Nunca guarda: devuelve un borrador que el
   * editor muestra para aceptar o descartar. Si la sugerencia usa marcadores
   * inexistentes llega con `valid: false` y el detalle en `issues`.
   */
  async assist(input: {
    action: AssistAction;
    html?: string;
    oggetto?: string;
    tipo?: string;
    lingua?: string;
    target_lingua?: string;
    instruction?: string;
  }): Promise<AssistResult> {
    // async: el API la encarga al demonio y responde {status:waiting, request_id}; sin interruptor o demonio responde
    // la sugerencia directamente, como antes (PLAN_MIGRACION_RPC_DEMONIO.md R2).
    // El asistente habla el código de tres letras del legado.
    const body = {
      ...input,
      lingua: input.lingua ? legacyLocale(input.lingua) : undefined,
      target_lingua: input.target_lingua
        ? legacyLocale(input.target_lingua)
        : undefined,
      async: true,
    };
    let raw = await http<RawWrite>(ASSIST, { method: "POST", body });
    assertOk(raw, "No se pudo obtener la sugerencia");
    const started = Date.now();
    while (isAssistQueued(objOf<unknown>(raw))) {
      const queued = objOf<AssistQueued>(raw);
      if (Date.now() - started > ASSIST_MAX_WAIT_MS)
        throw new Error("La IA no respondió a tiempo");
      await sleep(Math.max(500, queued.poll_after_ms ?? 1000));
      raw = await http<RawWrite>(ASSIST_STATE, {
        method: "GET",
        query: { request_id: queued.request_id },
      });
      assertOk(raw, "No se pudo obtener la sugerencia");
    }
    return objOf<AssistResult>(raw);
  },
};
