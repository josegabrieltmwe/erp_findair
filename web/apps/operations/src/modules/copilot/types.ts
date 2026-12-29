import type { AiExtractResult } from "@shared/ai-extract/aiExtract.service";

/** Canonical message kept in the conversation history sent to the backend. */
export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  /** Solo en `assistant`: nombres de las tools que usó el servidor para esa respuesta. */
  tools?: string[];
}

/** A tool the backend reported having executed for a turn. */
export interface ToolUsed {
  name: string;
  arguments: Record<string, unknown>;
}

/** A UI action emitted by the backend (`navigateTo`). `route` is a SPA route name from a closed list. */
export interface CopilotAction {
  type: string;
  [key: string]: unknown;
}

/** Write actions the backend can propose (closed list; anything else is dropped). */
export type ProposalAction =
  | "create_shipment"
  | "edit_cargo"
  | "cancel_cargo"
  | "cancel_express"
  | "complete_ldv_recipient"
  | "send_shipment_label"
  | "create_contact"
  | "edit_contact"
  | "share_shipment"
  | "mark_chat_read";

export type ProposalRisk = "medium" | "high";

export type CopilotFileDoc =
  | "ldv_tmwe"
  | "courier_label"
  | "awb_mawb"
  | "awb_hawb"
  | "invoice_pdf";

/** A download button under an assistant turn (URL built by the SPA, see services/files.ts). */
export interface CopilotFile {
  doc: CopilotFileDoc;
  id: number;
  url: string;
}

/** Optional cost line. The current backend payloads carry no costs; shown if they ever do (partners see costs). */
export interface ProposalCost {
  label?: string;
  amount: string | number;
  currency?: string;
}

/**
 * `proposals[0]` of copilot_chat. `payload` is signed server-side (sha256 of its JSON):
 * it must be sent back EXACTLY as received, so it is kept untouched and deep-frozen.
 */
export interface CopilotProposal {
  type: "confirm_proposal";
  proposal_id: string;
  token: string;
  action: ProposalAction;
  ruta: string;
  risk: ProposalRisk;
  reinforced_confirmation: boolean;
  draft: boolean;
  target: {
    kind: "express" | "cargo" | "contact";
    id: number | null;
    awb: string | null;
    reference: string | null;
  };
  payload: Readonly<Record<string, unknown>>;
  /** Before → after, computed by the server. */
  changes?: ProposalChange[];
  expires_at: string;
  expires_in: number;
  costs?: ProposalCost[];
}

export interface ProposalChange {
  field: string;
  before: string | null;
  after: string;
}

/** Body of POST api_copilot_write_proposal (op=confirmar). */
export interface ConfirmRequest {
  op: "confirmar";
  token: string;
  payload_override: Readonly<Record<string, unknown>>;
}

export type ReadbackStatus = "verified" | "mismatch" | "unverified";

/** Response shape of POST api_copilot_write_proposal (HTTP 200). */
export interface ConfirmResponse {
  success?: boolean;
  /** true = no clear answer from the ERP, the write may have happened. */
  uncertain?: boolean;
  executed?: boolean;
  result?: {
    success?: boolean;
    http_status?: number;
    error?: unknown;
    data?: unknown;
  };
  readback?: { status?: string; not_compared?: unknown };
}

/** Response shape of POST copilot_chat. */
export interface CopilotChatResponse {
  answer: string;
  actions: CopilotAction[];
  provider: string;
  model: string;
  tools_used: ToolUsed[];
  usage: { input: number; output: number };
  conversation: unknown[];
  /** 0 or 1 write proposal per turn; validate with parseProposal(). */
  proposals?: unknown[];
  /** Tables built by the server; validate with parseViews(). */
  views?: unknown[];
}

export interface CopilotTableView {
  type: "table";
  source: string;
  columns: string[];
  rows: Record<string, string | number | boolean | null>[];
  total: number;
  truncated: boolean;
}

/** A bubble rendered in the chat transcript. */
export interface ChatBubble {
  id: number;
  role: "user" | "assistant";
  text: string;
  toolsUsed?: ToolUsed[];
  views?: CopilotTableView[];
  error?: boolean;
  /** i18n key for a known error (rate limit, busy…); `text` keeps the raw message as fallback. */
  errorKey?: string;
  pending?: boolean;
  /** i18n key for the "pending" label; defaults to copilot.chat.thinking (see ChatBubble.vue). */
  pendingLabelKey?: string;
  /** Download buttons offered in this turn. */
  files?: CopilotFile[];
  /** Confirmation card state for this assistant turn. */
  proposal?: ProposalView;
  /** Metadata of the files this turn attached (AI Extract, docs/plan-extraccion-ia-erp.md §2.3). Content is never kept here. */
  attachments?: Array<{ filename: string; mimeType: string }>;
  /** «Una expedición por fichero»: un resultado por fichero adjuntado, cada uno se prepara aparte. */
  batch?: BatchItem[];
  /** Lo que el usuario escribió junto a esos ficheros: acompaña a cada expedición que se prepare. */
  batchCaption?: string;
}

/** Una tarjeta de «una expedición por fichero» (AI Extract, docs/plan-extraccion-ia-erp.md). */
export interface BatchItem {
  /** Posición del fichero en lo que se envió. */
  index: number;
  filename: string;
  mimeType: string;
  /** Campos leídos; sin él, `error` dice por qué el fichero no se pudo leer. */
  result?: AiExtractResult;
  error?: string;
  /** Ya se le pasó al Copilot para preparar su expedición. */
  prepared?: boolean;
}

/**
 * A file read client-side and waiting to be sent with the next chat turn (AI Extract,
 * docs/plan-extraccion-ia-erp.md §2.3). `base64` has no `data:` prefix.
 */
export interface PendingAttachment {
  filename: string;
  mimeType: string;
  base64: string;
  sizeBytes: number;
}

/** Why `attachFile()` refused a file (validated client-side before reading it). */
export type AttachError =
  | "too_large"
  | "unsupported_type"
  | "too_many"
  | "total_too_large";

export type ProposalStatus =
  | "pending"
  | "confirming"
  | "verified"
  | "unverified"
  | "mismatch"
  | "rejected"
  | "error"
  | "dismissed";

/** Reactive card state kept in the store (survives navigating away from the chat). */
export interface ProposalView {
  proposal: CopilotProposal;
  /** Date.now() when the proposal arrived: the countdown is relative to it (immune to clock skew). */
  receivedAt: number;
  status: ProposalStatus;
  /** Real outcome details once the backend answered. */
  outcome?: {
    httpStatus?: number;
    error?: string;
    notCompared: string[];
    createdId?: number;
  };
  /** Known error kind (see services/proposal.ts) when status === "error". */
  errorKind?: string;
  /** Whether the user can press Confirm again (transient errors only). */
  retryable?: boolean;
}
