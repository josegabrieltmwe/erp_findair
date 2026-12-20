/**
 * Convierte el resultado de `extractShipment` en el mensaje de texto que se manda al siguiente turno de
 * `copilot_chat` (docs/plan-extraccion-ia-erp.md §2.1 punto 3). Deliberadamente NO es el texto que se muestra
 * en la burbuja del usuario (eso es la leyenda corta del adjunto) — esto es lo que lee el Copilot para proponer
 * `create_shipment`. Cero cambios de contrato en `copilot_chat`: es un mensaje más, en texto plano.
 */
import type { AiExtractResult } from "@shared/ai-extract/aiExtract.service";

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Recorre objetos y listas: los bultos (`parcel_info.dimensions`) son listas de objetos. */
function flatten(
  value: unknown,
  path: string,
  out: Array<[string, string]>,
): void {
  if (Array.isArray(value) && value.some((v) => typeof v === "object" && v)) {
    value.forEach((v, i) => flatten(v, `${path}[${i + 1}]`, out));
    return;
  }
  if (isRecord(value)) {
    for (const [k, v] of Object.entries(value))
      flatten(v, path ? `${path}.${k}` : k, out);
    return;
  }
  const s = leafString(value);
  if (s !== "") out.push([path, s]);
}

function leafString(v: unknown): string {
  if (typeof v === "string") return v;
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  if (Array.isArray(v)) return v.map(leafString).filter(Boolean).join(", ");
  return "";
}

export interface SummaryOptions {
  /** El usuario escribió algo junto al adjunto: eso manda, no se pide preparar la expedición. */
  hasRequest?: boolean;
  /** Tope de caracteres del resumen (el API rechaza mensajes más largos). */
  maxChars?: number;
}

const TRUNCATED = "\n(Hay más datos que no caben en este mensaje.)";

export function summarizeExtraction(
  filenames: string | string[],
  result: AiExtractResult,
  { hasRequest = false, maxChars = 4000 }: SummaryOptions = {},
): string {
  const rows: Array<[string, string]> = [];
  flatten(result.extracted, "", rows);

  const instruction = hasRequest
    ? "úsalo para responder a lo que te pido arriba y no prepares una expedición si no te lo pido"
    : "prepárame la expedición con estos datos si tiene sentido, y pregúntame si falta algo importante";
  const names = Array.isArray(filenames) ? filenames : [filenames];
  const intro =
    names.length > 1
      ? `He adjuntado ${names.length} documentos de una misma expedición (${names.join(", ")}). Esto es lo que se ha podido leer automáticamente combinándolos`
      : `He adjuntado un documento (${names[0]}). Esto es lo que se ha podido leer automáticamente`;
  let text = `${intro}; ${instruction}:`;

  let tail = "";
  const total = result.filesTotal ?? names.length;
  if (names.length > 1 && (result.filesUsed ?? total) < total) {
    tail += `\n\nSolo se han podido usar ${result.filesUsed} de los ${total} documentos.`;
  }
  if (result.missingFields.length) {
    tail += `\n\nCampos que no se pudieron leer: ${result.missingFields.join(", ")}.`;
  }
  if (result.warnings.length) {
    tail += `\n\nAvisos de la extracción: ${result.warnings.join("; ")}.`;
  }

  // Los datos leídos tienen prioridad sobre los avisos cuando no cabe todo.
  const lines = rows.map(([k, v]) => `\n- ${k}: ${v}`);
  const all = text + lines.join("") + tail;
  if (all.length <= maxChars) return all;

  const room = maxChars - TRUNCATED.length;
  for (const line of lines) {
    if (text.length + line.length > room) break;
    text += line;
  }
  return (text + TRUNCATED).slice(0, Math.max(0, maxChars));
}
