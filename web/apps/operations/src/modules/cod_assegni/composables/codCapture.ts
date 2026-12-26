import type {
  CaptureCheck,
  CaptureReviewRow,
  CaptureState,
} from "../services/cod_capture_public.service";

/**
 * Lógica pura de la pantalla de captura con el móvil (sin Vue ni DOM): cuándo seguir sondeando, qué filas cambió la persona
 * y cómo se reduce una foto antes de subirla. Aparte de la página para poder probarla.
 */

/** Campos que la persona puede corregir mirando el papel. */
export const EDITABLE_FIELDS = [
  "numero_assegno",
  "banca",
  "documento",
  "importo",
] as const;
export type EditableField = (typeof EDITABLE_FIELDS)[number];
export type CheckDraft = Record<EditableField, string>;

/** Lado mayor máximo de la foto subida: legible para la lectura y mucho más ligera que la del sensor (límite de 8 MB en el API). */
export const MAX_SIDE_PX = 2000;
export const JPEG_QUALITY = 0.85;

/** ¿Hay hojas que el lector aún no ha terminado? Mientras las haya, la pantalla vuelve a preguntar. */
export function needsPolling(
  state: Pick<CaptureState, "files"> | null,
): boolean {
  return (
    !!state &&
    state.files.some(
      (f) => f.stato_proc === "pending" || f.stato_proc === "queued",
    )
  );
}

export function draftOf(check: CaptureCheck): CheckDraft {
  return {
    numero_assegno: check.numero_assegno ?? "",
    banca: check.banca ?? "",
    documento: check.documento ?? "",
    importo: check.importo ?? "",
  };
}

/**
 * Filas para guardar: solo las que la persona tocó y solo los campos distintos de lo leído. Una fila sin cambios no se
 * manda, así que «guardar» no marca como revisado lo que nadie miró; el que revisa sin cambiar nada usa `confirmAll`.
 */
export function changedRows(
  checks: CaptureCheck[],
  drafts: Record<number, CheckDraft>,
): CaptureReviewRow[] {
  const rows: CaptureReviewRow[] = [];
  for (const check of checks) {
    const draft = drafts[check.id];
    if (!draft) continue;
    const original = draftOf(check);
    const row: CaptureReviewRow = { id: check.id };
    let touched = false;
    for (const field of EDITABLE_FIELDS) {
      if (draft[field].trim() !== original[field].trim()) {
        row[field] = draft[field].trim();
        touched = true;
      }
    }
    if (touched) rows.push(row);
  }
  return rows;
}

/** Confirmar lo leído tal cual: manda todos los campos de las filas aún sin revisar (el API las marca como revisadas). */
export function confirmAll(
  checks: CaptureCheck[],
  drafts: Record<number, CheckDraft>,
): CaptureReviewRow[] {
  return checks
    .filter((c) => !c.reviewed || changedRows([c], drafts).length > 0)
    .map((c) => {
      const d = drafts[c.id] ?? draftOf(c);
      return {
        id: c.id,
        numero_assegno: d.numero_assegno.trim(),
        banca: d.banca.trim(),
        documento: d.documento.trim(),
        importo: d.importo.trim(),
      };
    });
}

/** Dimensiones tras reducir: el lado mayor no pasa de `max`; nunca se amplía. */
export function scaledSize(
  width: number,
  height: number,
  max: number = MAX_SIDE_PX,
): { width: number; height: number } {
  const longest = Math.max(width, height);
  if (longest <= max || longest <= 0) return { width, height };
  const k = max / longest;
  return { width: Math.round(width * k), height: Math.round(height * k) };
}

/** Parte base64 de un data URL (`data:image/jpeg;base64,XXXX` → `XXXX`). */
export function base64Of(dataUrl: string): string {
  const i = dataUrl.indexOf(",");
  return i >= 0 ? dataUrl.slice(i + 1) : dataUrl;
}

/** Reduce una foto del móvil a JPEG de lado ≤ MAX_SIDE_PX. Solo en el navegador. */
export async function shrinkPhoto(
  file: File,
): Promise<{ base64: string; mime: string }> {
  const bitmap = await createImageBitmap(file, {
    imageOrientation: "from-image",
  });
  const { width, height } = scaledSize(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas_unavailable");
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close?.();
  return {
    base64: base64Of(canvas.toDataURL("image/jpeg", JPEG_QUALITY)),
    mime: "image/jpeg",
  };
}
