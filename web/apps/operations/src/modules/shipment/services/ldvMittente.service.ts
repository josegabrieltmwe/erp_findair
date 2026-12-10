/**
 * Acceso al envío por lotes de la etiqueta al remitente:
 *   POST api_send_ldv_to_mittente_preview {id:[..]} → {items, contacts}
 *   POST api_send_ldv_to_mittente_bulk {items:[{id,to}], cc} → {queued, job_id}  (409 si ya hay un lote activo)
 *   GET  api_send_ldv_to_mittente_bulk?job_id=N → {job}
 * El API puede responder con o sin el sobre {success, data}: se aceptan las dos formas.
 */
import { http } from "./http";
import type { LdvJobStatus, LdvPreview } from "./ldvMittente.logic";

function unwrap<T>(res: unknown): T {
  const r = res as { data?: T } | T;
  return ((r as { data?: T })?.data ?? r) as T;
}

export const ldvMittenteService = {
  async preview(ids: number[]): Promise<LdvPreview> {
    const res = await http<unknown>("/api_send_ldv_to_mittente_preview", {
      method: "POST",
      body: { id: ids },
    });
    const p = unwrap<Partial<LdvPreview>>(res);
    const contacts = p.contacts && !Array.isArray(p.contacts) ? p.contacts : {};
    return { items: p.items ?? [], contacts };
  },

  /** Encola el envío y devuelve el job_id (con un lote activo el API responde 409; ver ldvMittente.logic). */
  async enqueue(
    items: { id: number; to: string[] }[],
    cc: string[],
  ): Promise<number> {
    const res = await http<unknown>("/api_send_ldv_to_mittente_bulk", {
      method: "POST",
      body: { items, cc },
    });
    const id = Number(unwrap<{ job_id?: number }>(res)?.job_id ?? 0);
    if (!id) throw new Error("ldv bulk not queued");
    return id;
  },

  async jobStatus(jobId: number): Promise<LdvJobStatus> {
    const res = await http<unknown>("/api_send_ldv_to_mittente_bulk", {
      query: { job_id: jobId },
    });
    return unwrap<{ job: LdvJobStatus }>(res).job;
  },
};
