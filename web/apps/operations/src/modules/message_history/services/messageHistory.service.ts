import { http } from "@shared/anagrafiche/services/http";

/** Canal de envío (`docsstory.metodo`). */
export type DocsstoryMetodo = "M" | "S" | "F" | "C" | "P";
/** Resultado del envío (`docsstory.esito`). */
export type DocsstoryEsito = "WRK" | "OK" | "KO";

export interface DocsstoryRecord {
  id: number;
  id_anagr: number;
  tipo: string;
  metodo: DocsstoryMetodo;
  dest_msg: string;
  descriz: string;
  esito: DocsstoryEsito;
  insert_datetime: string;
  file1_nome?: string | null;
}

export interface DocsstoryListFilters {
  id_anagr?: number;
  tipo?: string;
  metodo?: DocsstoryMetodo;
  esito?: DocsstoryEsito;
  page?: number;
  limit?: number;
}

/** El API pagina con `pagination` (no con `total` en la raíz). */
export interface DocsstoryListResponse {
  success: boolean;
  data: DocsstoryRecord[];
  pagination?: { total: number; page: number; per_page: number; total_pages: number };
}

export interface DocsstoryItemResponse {
  success: boolean;
  data: DocsstoryRecord;
}

/**
 * Histórico de mensajes enviados (`docsstory`).
 *
 * Backend: `/api_docsstory_crud` (GET lista paginada, más reciente primero) y
 * `/api_docsstory_resend` (POST: clona el registro y lo vuelve a enviar por su
 * canal). Usa el cliente HTTP de `@shared/anagrafiche`, el mismo que el resto de
 * módulos de operaciones (resuelve la base `/bff/v1` y renueva la sesión).
 *
 * Los tipos viven aquí: los de `@shared/services/docsstory.service` (sin ningún
 * consumidor) esperan `total` en la raíz, y el API lo da en `pagination.total`.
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
