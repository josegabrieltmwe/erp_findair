/** Lógica pura del plan de pagos manual: validar una cuota suelta y medir el descuadre con el total de la factura. */

import { round2 } from "./collectModel";

export type InstallmentError =
  | "date_required"
  | "date_invalid"
  | "amount_required"
  | "amount_zero"
  | "sign_mismatch"
  | null;

export interface InstallmentDraft {
  scadenza: string;
  importo: number | null | undefined;
  id_pagam_metodi?: number | null;
}

function isYmd(v: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

/** Primer problema de la cuota, o null. El signo del importe debe ser el del total de la factura (el API lo exige). */
export function validateInstallment(
  draft: InstallmentDraft,
  invoiceTotal: number,
): InstallmentError {
  if (!draft.scadenza) return "date_required";
  if (!isYmd(draft.scadenza)) return "date_invalid";
  const a = draft.importo;
  if (a === null || a === undefined || Number.isNaN(Number(a)))
    return "amount_required";
  if (Number(a) === 0) return "amount_zero";
  if (invoiceTotal !== 0 && Number(a) > 0 !== invoiceTotal > 0)
    return "sign_mismatch";
  return null;
}

/** Cuerpo del alta (id_fattura) o de la edición (id). `tipo` lo fija el API según la factura. */
export function buildInstallmentBody(
  draft: InstallmentDraft,
  key: { id_fattura: number } | { id: number },
): Record<string, unknown> {
  const body: Record<string, unknown> = {
    ...key,
    importo: round2(Number(draft.importo)),
    scadenza: draft.scadenza,
  };
  if (draft.id_pagam_metodi) body.id_pagam_metodi = draft.id_pagam_metodi;
  return body;
}

/**
 * Diferencia entre el total de la factura y la suma de sus cuotas (cobradas y pendientes): 0 si cuadra.
 * Positivo = faltan cuotas por repartir; negativo = las cuotas superan el total.
 */
export function scheduleGap(
  invoiceTotal: number,
  installments: { importo: number | string }[],
): number {
  const sum = installments.reduce((s, p) => s + Number(p.importo || 0), 0);
  const gap = round2(Number(invoiceTotal) - sum);
  return Math.abs(gap) < 0.005 ? 0 : gap;
}
