/**
 * Lógica pura de «pedir un reembolso» (pantalla «Cobros con tarjeta»). Es solo UX: el API vuelve a validar el importe,
 * el permiso y la segunda aprobación.
 */
import { hasScope, type AccessSnapshot } from "@shared/composables/useAccess";
import type { PayPayment, PayRefund } from "@shared/payment_gateways/services/paymentGateways.service";
import { toMinor } from "./payOnlineModel";

export const REFUND_SCOPE = "payment_gateways:write";

const REFUNDABLE_STATUSES = ["succeeded", "partially_refunded"];
/** Estados de un reembolso que ya comprometen importe (los mismos que suma el API). */
const RESERVING = ["awaiting_approval", "pending", "succeeded"];

/** Céntimos que aún se pueden pedir: lo cobrado menos los reembolsos hechos o en curso. */
export function refundableMinor(
  payment: Pick<PayPayment, "amount_minor">,
  refunds: readonly Pick<PayRefund, "status" | "amount_minor">[],
): number {
  const reserved = refunds.filter((r) => RESERVING.includes(r.status)).reduce((n, r) => n + r.amount_minor, 0);
  return Math.max(0, Number(payment.amount_minor ?? 0) - reserved);
}

export function canRequestRefund(
  access: AccessSnapshot,
  payment: Pick<PayPayment, "status" | "method">,
): boolean {
  return hasScope(access, REFUND_SCOPE) && REFUNDABLE_STATUSES.includes(payment.status) && payment.method !== "bank_transfer";
}

export type RefundAmountError = "required" | "invalid" | "not_positive" | "exceeds" | null;

export function validateRefundAmount(input: string, maxMinor: number): RefundAmountError {
  if (input.trim() === "") return "required";
  const minor = toMinor(input);
  if (minor === null) return "invalid";
  if (minor <= 0) return "not_positive";
  return minor > maxMinor ? "exceeds" : null;
}
