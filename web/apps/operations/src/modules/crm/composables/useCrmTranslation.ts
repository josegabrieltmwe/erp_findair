import { onUnmounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";

import {
  preferredTranslationLang,
  rememberTranslationLang,
} from "@shared/composables/useChatTranslation";
import { communicationService } from "../../communication/services/communication.service";
import type { MessageTranslation } from "../../communication/types";

/** ISO-2 del selector -> ISO-3 del API de comunicación. */
const ISO3: Record<string, string> = {
  en: "ENG",
  it: "ITA",
  es: "SPA",
  de: "TED",
  nl: "OLA",
};
const POLL_MS = 3000;
const POLL_MAX = 25;

/** Id de mensaje del hilo (contrato de comunicación): apertura = 1, avance = crm_exe.id + 1. */
export const OPENING_MESSAGE_ID = 1;
export const eventMessageId = (eventId: number): number => eventId + 1;

/**
 * Traducción de los mensajes de una pratica CRM: es la conversación `ticket:<id>` de la plataforma de comunicación, así
 * que comparte lo ya traducido con los tickets y con FindAir. Solo el botón encarga una traducción nueva.
 */
export function useCrmTranslation(
  idCrm: () => number,
  revision: () => number,
  onError: () => void,
) {
  const { locale } = useI18n();
  const targetLang = ref(preferredTranslationLang(String(locale.value)));
  /** Mensajes que se pueden traducir (están en el hilo y no son propios). */
  const translatable = ref(new Set<number>());
  const translations = ref<Record<number, MessageTranslation>>({});
  let timer: number | null = null;
  let attempts = 0;
  let generation = 0;

  function stopPolling(): void {
    if (timer !== null) window.clearTimeout(timer);
    timer = null;
  }

  function pendingIds(): number[] {
    return Object.keys(translations.value)
      .map(Number)
      .filter((id) => translations.value[id].status === "pending");
  }

  async function load(): Promise<void> {
    const current = generation;
    try {
      const res = await communicationService.listMessages(
        `ticket:${idCrm()}`,
        100,
        ISO3[targetLang.value],
      );
      if (current !== generation) return;
      const next = { ...translations.value };
      const ids = new Set<number>();
      for (const m of res.items ?? []) {
        if (!m.sender.is_me) ids.add(m.id);
        if (m.translation) next[m.id] = m.translation;
      }
      translatable.value = ids;
      translations.value = next;
    } catch {
      // Sin hilo accesible: no se ofrecen traducciones.
    }
  }

  function poll(): void {
    stopPolling();
    if (!pendingIds().length) return;
    if (attempts++ >= POLL_MAX) {
      const next = { ...translations.value };
      for (const id of pendingIds()) delete next[id];
      translations.value = next;
      onError();
      return;
    }
    timer = window.setTimeout(() => {
      void load().then(poll);
    }, POLL_MS);
  }

  async function translate(messageId: number): Promise<void> {
    const current = generation;
    try {
      const translation = await communicationService.translate(
        `ticket:${idCrm()}`,
        messageId,
        ISO3[targetLang.value],
      );
      if (current !== generation) return;
      translations.value = { ...translations.value, [messageId]: translation };
      attempts = 0;
      poll();
    } catch {
      onError();
    }
  }

  watch(
    [idCrm, targetLang],
    () => {
      generation++;
      stopPolling();
      rememberTranslationLang(targetLang.value);
      translatable.value = new Set();
      translations.value = {};
      void load().then(poll);
    },
    { immediate: true },
  );
  watch(revision, () => void load());
  onUnmounted(() => {
    generation++;
    stopPolling();
  });

  return { targetLang, translatable, translations, translate };
}
