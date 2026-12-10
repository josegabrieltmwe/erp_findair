/** Tipos de la importación de la libreta de direcciones (api_rubrica_import). */

/** Fila normalizada que devuelve el API en el POST y que el PUT recibe de vuelta. */
export interface RubricaRow {
  _row?: number;
  _valid?: boolean;
  _errors?: unknown;
  nome?: string;
  [field: string]: unknown;
}

export interface RubricaPreviewResult {
  file_headers: string[];
  total_rows: number;
  valid_rows: number;
  invalid_rows: number;
  /** Primeras 50 filas (solo para enseñar). */
  preview: RubricaRow[];
  /** Todas las filas ya normalizadas: son las que se devuelven en el PUT. */
  rows: RubricaRow[];
}

export interface RubricaImportOptions {
  skip_duplicates: boolean;
  id_lista?: number;
  new_list_name?: string;
}

export interface RubricaRowError {
  row: number;
  error: string;
}

export interface RubricaImportResult {
  total?: number;
  imported: number;
  duplicates: number;
  errors: RubricaRowError[];
  errors_truncated?: boolean;
  list_id?: number;
  list_added?: number;
}

export type RubricaJobState = "pending" | "running" | "done" | "failed";

export interface RubricaJobStatus {
  status: RubricaJobState | string;
  progress_done: number;
  progress_total: number;
  result: RubricaImportResult | null;
  error_msg: string | null;
}

export interface RubricaList {
  id: number;
  name: string;
  addresses?: number;
}
