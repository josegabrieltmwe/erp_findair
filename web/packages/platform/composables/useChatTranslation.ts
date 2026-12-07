import { ref, watch, type Ref } from "vue";
import { useI18n } from "vue-i18n";

import {
  chatService,
  type ChatMessage,
  type ShipmentType,
} from "@shared/services/chat.service";

/** Idiomas del selector (todos entre los que admite el backend). */
export const CHAT_TRANSLATION_LANGS = [
  { code: "en", label: "English" },
  { code: "it", label: "Italiano" },
  { code: "es", label: "Español" },
  { code: "de", label: "Deutsch" },
  { code: "nl", label: "Nederlands" },
];

const STORAGE_KEY = "chat.translate_lang";

export interface MessageTranslation {
  lang: string;
  text: string;
  loading: boolean;
  visible: boolean;
}

function isSupported(code: string | null): code is string {
  return CHAT_TRANSLATION_LANGS.some((l) => l.code === code);
}

/** El elegido la última vez; si no, el idioma de la interfaz. */
export function preferredTranslationLang(uiLocale: string): string {
  let stored: string | null = null;
  try {
    stored = window.localStorage.getItem(STORAGE_KEY);
  } catch {
    // sin almacenamiento: se usa el idioma de la interfaz
  }
  if (isSupported(stored)) return stored;
  const ui = uiLocale.slice(0, 2).toLowerCase();
  return isSupported(ui) ? ui : "en";
}

export function rememberTranslationLang(lang: string): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    // preferencia no persistida
  }
}

/**
 * Traducción de los mensajes del chat de expedición (compartido por los
 * drawers de shipment y cargo). Las traducciones ya guardadas llegan con la
 * lista (`translated_body`) sin coste; solo el botón pide una nueva.
 */
export function useChatTranslation(
  shipmentType: ShipmentType,
  messages: Ref<ChatMessage[]>,
  onError: () => void,
) {
  const { locale } = useI18n();
  const targetLang = ref(preferredTranslationLang(String(locale.value)));
  const translations = ref<Record<number, MessageTranslation>>({});

  function set(id: number, value: MessageTranslation): void {
    translations.value = { ...translations.value, [id]: value };
  }

  /** Pinta las traducciones que vienen con una lista pedida en `lang`. */
  function seed(list: ChatMessage[], lang: string): void {
    if (lang !== targetLang.value) return;
    for (const m of list) {
      if (m.translated_body && translations.value[m.id]?.lang !== lang) {
        set(m.id, {
          lang,
          text: m.translated_body,
          loading: false,
          visible: true,
        });
      }
    }
  }

  async function translate(m: ChatMessage): Promise<void> {
    const lang = targetLang.value;
    const existing = translations.value[m.id];
    if (existing?.loading) return;
    // Ya traducida a este idioma: solo alterna mostrar/ocultar.
    if (existing && existing.lang === lang) {
      set(m.id, { ...existing, visible: !existing.visible });
      return;
    }
    set(m.id, { lang, text: "", loading: true, visible: true });
    try {
      const r = await chatService.translate(
        m.id,
        m.shipment_id,
        lang,
        shipmentType,
      );
      if (!r.success) throw new Error();
      // Si mientras tanto cambió el idioma, esta respuesta ya no se muestra.
      if (lang !== targetLang.value) return;
      set(m.id, {
        lang,
        text: r.data.translated_body,
        loading: false,
        visible: true,
      });
    } catch {
      const rest = { ...translations.value };
      delete rest[m.id];
      translations.value = rest;
      onError();
    }
  }

  // Al cambiar de idioma se descartan las anteriores y se piden las guardadas.
  watch(targetLang, async (lang) => {
    rememberTranslationLang(lang);
    translations.value = {};
    const first = messages.value[0];
    if (!first) return;
    try {
      const r = await chatService.list(
        first.shipment_id,
        shipmentType,
        undefined,
        lang,
      );
      if (r.success) seed(r.data.messages, lang);
    } catch {
      // sin las guardadas: quedan los originales y el botón
    }
  });

  return { targetLang, translations, translate, seed };
}
