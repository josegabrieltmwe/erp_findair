import { ref, watch, type Ref } from "vue";
import { chatService, type ShipmentType } from "@shared/services/chat.service";
import { useChatStore } from "@shared/stores/chat.store";

/**
 * Mensajes de chat sin leer de UN registro (expedición o cargo), para el badge del botón «Comunicación».
 *
 * El contador global del chat (`chat.counter.total`) suma todos los chats del usuario, también los de CRM: usarlo en la
 * ficha de un envío mostraba «45» en un envío sin ningún mensaje. Aquí se pide la lista de mensajes del propio registro
 * (la misma petición que hace el cajón del chat) y se toma su `unread`. Se repite cuando cambia el registro o cuando el
 * contador global cambia (el SSE `unread_count_changed` lo refresca al llegar o leerse un mensaje).
 */
export function useRecordChatUnread(
  id: Ref<number | null>,
  type: ShipmentType,
): Ref<number> {
  const unread = ref(0);
  const chat = useChatStore();
  let seq = 0;

  async function load(): Promise<void> {
    const mine = ++seq;
    const rid = id.value;
    if (!rid) {
      unread.value = 0;
      return;
    }
    try {
      const r = await chatService.list(rid, type);
      // Una respuesta tardía de otro registro no debe pisar la del actual.
      if (mine === seq && r.success) unread.value = Number(r.data.unread) || 0;
    } catch {
      if (mine === seq) unread.value = 0;
    }
  }

  watch([id, () => chat.counter?.total], load, { immediate: true });
  return unread;
}
