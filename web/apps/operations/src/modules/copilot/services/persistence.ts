/**
 * La conversación sobrevive a una recarga de la pestaña (sessionStorage), ligada a quién la escribió:
 * usuario, partner y suplantación. Al cambiar cualquiera de los tres, lo guardado se borra.
 */
import type { ChatBubble, ChatMessage } from "../types";

const PREFIX = "tmwe.copilot.";

interface Bootstrap {
  userKey?: string | null;
  partnerId?: number | null;
  userImpersonation?: { target?: { id?: number } } | null;
}

interface Saved {
  bubbles: ChatBubble[];
  history: ChatMessage[];
  nextId: number;
}

function storageKey(): string | null {
  const b = (window as unknown as { __TMWE_OPERATIONS__?: Bootstrap })
    .__TMWE_OPERATIONS__;
  if (!b?.userKey) return null;
  return `${PREFIX}${b.userKey}|${b.partnerId ?? ""}|${b.userImpersonation?.target?.id ?? ""}`;
}

export function restoreConversation(): Saved | null {
  try {
    const key = storageKey();
    for (const other of Object.keys(window.sessionStorage)) {
      if (other.startsWith(PREFIX) && other !== key) {
        window.sessionStorage.removeItem(other);
      }
    }
    const raw = key ? window.sessionStorage.getItem(key) : null;
    if (!raw) return null;
    const saved = JSON.parse(raw) as Saved;
    for (const bubble of saved.bubbles) {
      // Una confirmación a medias: no se sabe si se ejecutó y no se puede repetir.
      if (bubble.proposal?.status === "confirming") {
        bubble.proposal.status = "error";
        bubble.proposal.errorKind = "uncertain";
        bubble.proposal.retryable = false;
      }
    }
    return saved;
  } catch {
    return null;
  }
}

export function saveConversation(
  bubbles: ChatBubble[],
  history: ChatMessage[],
  nextId: number,
): void {
  try {
    const key = storageKey();
    if (!key) return;
    if (bubbles.length === 0) {
      window.sessionStorage.removeItem(key);
      return;
    }
    // La respuesta en curso no se puede recuperar tras recargar: no se guarda su burbuja.
    const saved: Saved = {
      bubbles: bubbles.filter((b) => !b.pending),
      history,
      nextId,
    };
    window.sessionStorage.setItem(key, JSON.stringify(saved));
  } catch {
    // Sin sitio o sin permiso: la conversación queda solo en memoria.
  }
}
