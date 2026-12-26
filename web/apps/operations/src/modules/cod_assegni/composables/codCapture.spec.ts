import { describe, expect, it } from "vitest";
import type {
  CaptureCheck,
  CaptureState,
} from "../services/cod_capture_public.service";
import {
  base64Of,
  changedRows,
  confirmAll,
  draftOf,
  needsPolling,
  scaledSize,
} from "./codCapture";

const check = (over: Partial<CaptureCheck> = {}): CaptureCheck => ({
  id: 1,
  file_id: 10,
  fonte: null,
  numero_assegno: "123",
  banca: "BPM",
  documento: "1001065119",
  importo_cents: 12050,
  importo: "120,50",
  valuta: "EUR",
  confidence: 0.9,
  source: "photo_ocr",
  reviewed: false,
  ...over,
});

const stateWith = (
  ...stati: CaptureState["files"][number]["stato_proc"][]
): CaptureState => ({
  session: {
    id: 1,
    bill_no: null,
    bill_date: null,
    descriz: null,
    files_count: stati.length,
    max_files: 20,
  },
  files: stati.map((s, i) => ({
    id: i + 1,
    ruolo: "contrassegno" as const,
    n_righe: 0,
    stato_proc: s,
    error_msg: null,
  })),
  checks: [],
  captured: { count: 0, cents: 0, amount: "0,00" },
});

describe("codCapture", () => {
  it("sondea mientras haya hojas pendientes o en cola, y no con las terminadas o fallidas", () => {
    expect(needsPolling(null)).toBe(false);
    expect(needsPolling(stateWith("extracted", "failed", "reviewed"))).toBe(
      false,
    );
    expect(needsPolling(stateWith("extracted", "queued"))).toBe(true);
    expect(needsPolling(stateWith("pending"))).toBe(true);
  });

  it("solo manda lo que la persona cambió, campo a campo", () => {
    const c = check();
    const d = { 1: { ...draftOf(c), importo: "125,00 " } };
    expect(changedRows([c], d)).toEqual([{ id: 1, importo: "125,00" }]);
    expect(changedRows([c], { 1: draftOf(c) })).toEqual([]);
    expect(changedRows([c], {})).toEqual([]);
  });

  it("confirmar todo manda las filas sin revisar completas y las ya revisadas solo si cambiaron", () => {
    const a = check({ id: 1 });
    const b = check({ id: 2, reviewed: true });
    const rows = confirmAll([a, b], { 1: draftOf(a), 2: draftOf(b) });
    expect(rows.map((r) => r.id)).toEqual([1]);
    expect(rows[0]).toEqual({
      id: 1,
      numero_assegno: "123",
      banca: "BPM",
      documento: "1001065119",
      importo: "120,50",
    });
    const edited = confirmAll([a, b], {
      1: draftOf(a),
      2: { ...draftOf(b), banca: "UBI" },
    });
    expect(edited.map((r) => r.id)).toEqual([1, 2]);
  });

  it("reduce sin ampliar y conserva la proporción", () => {
    expect(scaledSize(4000, 3000)).toEqual({ width: 2000, height: 1500 });
    expect(scaledSize(3000, 4000)).toEqual({ width: 1500, height: 2000 });
    expect(scaledSize(800, 600)).toEqual({ width: 800, height: 600 });
  });

  it("extrae la parte base64 de un data URL", () => {
    expect(base64Of("data:image/jpeg;base64,QUJD")).toBe("QUJD");
    expect(base64Of("QUJD")).toBe("QUJD");
  });
});
