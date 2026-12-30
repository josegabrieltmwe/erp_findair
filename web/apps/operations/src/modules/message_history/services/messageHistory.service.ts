import { http } from "@shared/anagrafiche/services/http";
import type {
  DocsstoryItemResponse,
  DocsstoryListFilters,
  DocsstoryListResponse,
} from "@shared/services/docsstory.service";

/**
 * Histórico de mensajes enviados (`docsstory`).
 *
 * Backend: `/api_docsstory_crud` (GET lista paginada, más reciente primero) y
 * `/api_docsstory_resend` (POST: clona el registro y lo vuelve a enviar por su
 * canal). Usa el cliente HTTP de `@shared/anagrafiche`, el mismo que el resto de
 * módulos de operaciones (resuelve la base `/bff/v1` y renueva la sesión).
 *
 * Los tipos se toman del servicio compartido; solo se reutilizan los tipos.
 */
export const messageHistoryService = {
  list(filters: DocsstoryListFilters = {}): Promise<DocsstoryListResponse> {
    const query: Record<string, string | number> = {};
    for (const [k, v] of Object.entries(filters)) {
      if (v !== undefined && v !== "") query[k] = v as string | number;
    }
    return http<DocsstoryListResponse>("/api_docsstory_crud", { query });
  },

  resend(id: number): Promise<DocsstoryItemResponse> {
    return http<DocsstoryItemResponse>("/api_docsstory_resend", {
      method: "POST",
      body: { id },
    });
  },
};
