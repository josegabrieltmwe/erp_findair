/**
 * Acceso a api_rubrica_import (importar la libreta de direcciones desde CSV/XLSX):
 *   POST {file_content(base64), file_name} → preview con TODAS las filas normalizadas (`rows`)
 *   PUT  {rows, skip_duplicates, id_lista|new_list_name, async:1} → {queued, job_id}  (409 si ya hay una en curso)
 *   GET  ?job_id=N → {job:{status, progress_done, progress_total, result}}
 * Las listas existentes salen de GET rubrica_lists.
 */
import { http } from "@shared/anagrafiche/services/http";
import type {
  RubricaImportOptions,
  RubricaJobStatus,
  RubricaList,
  RubricaPreviewResult,
  RubricaRow,
} from "../rubricaTypes";

interface Envelope<T> {
  success?: boolean;
  data: T;
  message?: string;
}

/** Contenido del archivo en base64 (sin el prefijo `data:...;base64,`). */
export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error ?? new Error("read_error"));
    reader.onload = () => {
      const s = String(reader.result ?? "");
      resolve(s.slice(s.indexOf(",") + 1));
    };
    reader.readAsDataURL(file);
  });
}

export const rubricaImportService = {
  async preview(
    fileContent: string,
    fileName: string,
  ): Promise<RubricaPreviewResult> {
    const res = await http<Envelope<RubricaPreviewResult>>(
      "/api_rubrica_import",
      {
        method: "POST",
        body: { file_content: fileContent, file_name: fileName },
      },
    );
    return res.data;
  },

  /** Encola la importación y devuelve el job_id. Con un trabajo activo el API responde 409 (ver rubricaJob.logic). */
  async enqueue(
    rows: RubricaRow[],
    options: RubricaImportOptions,
  ): Promise<number> {
    const body: Record<string, unknown> = {
      rows,
      async: 1,
      skip_duplicates: options.skip_duplicates,
    };
    if (options.id_lista && options.id_lista > 0)
      body.id_lista = options.id_lista;
    else if (options.new_list_name?.trim())
      body.new_list_name = options.new_list_name.trim();
    const res = await http<Envelope<{ job_id?: number }>>(
      "/api_rubrica_import",
      { method: "PUT", body },
    );
    const id = Number(res.data?.job_id ?? 0);
    if (!id) throw new Error("rubrica import not queued");
    return id;
  },

  /** Estado de un trabajo (solo lectura, repetible). */
  async jobStatus(jobId: number): Promise<RubricaJobStatus> {
    const res = await http<Envelope<{ job: RubricaJobStatus }>>(
      "/api_rubrica_import",
      { query: { job_id: jobId } },
    );
    return res.data.job;
  },

  async lists(): Promise<RubricaList[]> {
    const res = await http<Envelope<RubricaList[]> | RubricaList[]>(
      "/rubrica_lists",
      { method: "GET" },
    );
    const raw = Array.isArray(res) ? res : (res.data ?? []);
    return Array.isArray(raw) ? raw : [];
  },
};
