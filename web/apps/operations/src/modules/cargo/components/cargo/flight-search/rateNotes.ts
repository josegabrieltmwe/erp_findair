/**
 * Notas y condiciones que llegan con una tarifa y que hay que avisar.
 *
 * Origen, medido sobre la BD de sandbox (webcargo_rates_cache y klm_rate_cache):
 *
 *   published (WebCargo "xml_api")
 *     - `notes`: texto libre de la tarifa (70 % de las filas). Ej.: "Rates do not
 *       guarantee confirmation of space", "Rates valid from all stations via ..."
 *     - `surcharges[].notes`: condiciones de cada recargo (WAR "XD - cao flights",
 *       CCC "MAWB 10 EUR per M-AWB", FWB "customer service fee..."). "Included"
 *       no es una condicion, es el estado del recargo: se descarta.
 *     - `validity.promo_text`: promocion (casi siempre vacio).
 *
 *   realtime (WebCargo "WebCargo Quote")
 *     - `remarks.value` (26 % de las filas): "MXP : Export:A319: max. weight per
 *       piece: 100Kg.:Export:No shipments ...,BOS : Import:Shipments of alcohol
 *       are prohibited ...". Una entrada por estacion, separadas por coma, cada una
 *       con tramos "Export:" / "Import:".
 *     - `additionalInformation.information[]` {key, value}: "Automatic confirmation
 *       is not possible and needs manual assessment due to capacity reasons".
 *
 *   klm_quote (KLM/AF Quote)
 *     - `quote_data.carrierRemarks[]` {type, text}: avisos del carrier por vuelo
 *       ("South African customs require COMMERCIAL INVOICES ...", "IBC containers
 *       are NOT accepted by some truckers").
 *
 *   klm (KLM/AF Rates)
 *     - No trae texto libre: solo producto y codigos de manipulacion, que ya
 *       muestra rateInfo.
 *
 * Nada de esto se inventa ni se traduce: es texto del carrier y se enseña tal cual.
 */
import type { NormalizedRate } from "@cargo/services/flight_search.service";

export type NoteSeverity = "warning" | "info";

export interface RateNote {
  /** Texto del carrier, sin tocar. */
  text: string;
  severity: NoteSeverity;
  /** Clave i18n del origen ("Nota de la tarifa", "Condicion del recargo"…). */
  originKey: string;
  /** Estacion (MXP, BOS…) o recargo (WAR, CCC…) al que se refiere, si lo hay. */
  scope?: string;
  /** Export / Import cuando el carrier lo distingue. */
  direction?: "export" | "import";
}

/** Palabras que convierten una nota informativa en un aviso. */
const WARNING_RE =
  /prohibit|not accepted|\bnot\b.*\b(possible|allowed|accepted)\b|no shipments|require|need[s]?\b|must\b|manual assessment|restrict|embargo|permit|ok2fwd|ok to forward|max\.? weight|only\b/i;

export function severityOf(text: string): NoteSeverity {
  return WARNING_RE.test(text) ? "warning" : "info";
}

function clean(s: unknown): string {
  return String(s ?? "")
    .replace(/\s+/g, " ")
    .trim();
}

/** `{value: x}` o x. WebCargo envuelve casi todo en `{value}`. */
function unwrap(v: unknown): unknown {
  if (v && typeof v === "object" && "value" in (v as object)) {
    return (v as { value: unknown }).value;
  }
  return v;
}

/**
 * "MXP : Export:A319: max. weight per piece: 100Kg.:Export:No shipments ...,
 *  BOS : Import:Shipments of alcohol are prohibited..." -> notas por estacion.
 */
export function parseRealtimeRemarks(raw: string): RateNote[] {
  const out: RateNote[] = [];
  const entries = raw.split(/,(?=\s*[A-Z]{3}\s:\s)/);
  for (const entry of entries) {
    const m = entry.match(/^\s*([A-Z]{3})\s:\s(.*)$/s);
    const station = m ? m[1] : undefined;
    const body = m ? m[2] : entry;
    const parts = body.split(/:?(?=(?:Export|Import):)/);
    for (const part of parts) {
      const pm = part.match(/^(Export|Import):(.*)$/s);
      const direction = pm
        ? (pm[1].toLowerCase() as "export" | "import")
        : undefined;
      const text = clean(pm ? pm[2] : part).replace(/^[:.]+|[:]+$/g, "");
      if (!text) continue;
      out.push({
        text: clean(text),
        severity: severityOf(text),
        originKey: "cargo.flight.note_origin_remarks",
        scope: station,
        direction,
      });
    }
  }
  return out;
}

/** Condiciones de recargo que no son solo el estado "Included". */
function surchargeNotes(r: NormalizedRate): RateNote[] {
  const out: RateNote[] = [];
  const list = (r as { surcharges?: unknown }).surcharges;
  if (!Array.isArray(list)) return out;
  for (const s of list) {
    if (!s || typeof s !== "object") continue;
    const item = s as { code?: unknown; notes?: unknown };
    const text = clean(item.notes);
    if (!text || /^included$/i.test(text) || /^none$/i.test(text)) continue;
    out.push({
      text,
      severity: severityOf(text),
      originKey: "cargo.flight.note_origin_surcharge",
      scope: clean(item.code) || undefined,
    });
  }
  return out;
}

export function notesOf(r: NormalizedRate): RateNote[] {
  const out: RateNote[] = [];
  const raw = r as Record<string, unknown>;

  // published: nota libre y promocion
  if (r.source === "published" || r.source === "klm") {
    const note = clean(raw.notes);
    if (note) {
      out.push({
        text: note,
        severity: severityOf(note),
        originKey: "cargo.flight.note_origin_rate",
      });
    }
    const promo = clean((raw.validity as { promo_text?: unknown })?.promo_text);
    if (promo && !/^none$/i.test(promo)) {
      out.push({
        text: promo,
        severity: "info",
        originKey: "cargo.flight.note_origin_promo",
      });
    }
    out.push(...surchargeNotes(r));
  }

  // realtime: remarks por estacion e informacion adicional (revision manual)
  if (r.source === "realtime") {
    const remarks = clean(unwrap(raw.remarks));
    if (remarks) out.push(...parseRealtimeRemarks(remarks));
    const info = (raw.additionalInformation as { information?: unknown })
      ?.information;
    if (Array.isArray(info)) {
      for (const it of info) {
        const k = clean(unwrap((it as { key?: unknown })?.key)).replace(
          /:$/,
          "",
        );
        const v = clean(unwrap((it as { value?: unknown })?.value));
        if (!v) continue;
        out.push({
          text: v,
          severity: severityOf(v),
          originKey: "cargo.flight.note_origin_additional",
          scope: k || undefined,
        });
      }
    }
  }

  // KLM/AF quote: avisos del carrier por vuelo
  if (r.source === "klm_quote") {
    const cr =
      (raw.quote_data as { carrierRemarks?: unknown })?.carrierRemarks ??
      (raw.provider_details as { carrier?: { remarks?: unknown } })?.carrier
        ?.remarks;
    if (Array.isArray(cr)) {
      for (const x of cr) {
        const text = clean((x as { text?: unknown })?.text);
        if (!text) continue;
        out.push({
          text,
          severity: severityOf(text),
          originKey: "cargo.flight.note_origin_carrier",
        });
      }
    }
  }

  // Sin duplicados (el mismo aviso llega repetido por estacion o por vuelo).
  const seen = new Set<string>();
  return out.filter((n) => {
    const key = `${n.scope ?? ""}|${n.direction ?? ""}|${n.text}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export interface NotesSummary {
  count: number;
  warnings: number;
}

export function notesSummary(notes: RateNote[]): NotesSummary {
  return {
    count: notes.length,
    warnings: notes.filter((n) => n.severity === "warning").length,
  };
}
