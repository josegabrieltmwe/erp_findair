import { describe, expect, it } from "vitest";
import { canRequestRefund, refundableMinor, validateRefundAmount } from "./refundModel";

const access = (scopes: string[]) => ({ scopes }) as never;

describe("refundModel", () => {
  it("descuenta los reembolsos hechos y en curso, no los cancelados ni fallidos", () => {
    const refunds = [
      { status: "succeeded" as const, amount_minor: 1000 },
      { status: "awaiting_approval" as const, amount_minor: 2000 },
      { status: "pending" as const, amount_minor: 500 },
      { status: "canceled" as const, amount_minor: 9000 },
      { status: "failed" as const, amount_minor: 9000 },
    ];
    expect(refundableMinor({ amount_minor: 10000 }, refunds)).toBe(6500);
    expect(refundableMinor({ amount_minor: 100 }, refunds)).toBe(0);
  });

  it("solo con payment_gateways:write y un cobro con tarjeta confirmado", () => {
    const write = access(["payment_gateways:write"]);
    expect(canRequestRefund(write, { status: "succeeded", method: "card" })).toBe(true);
    expect(canRequestRefund(write, { status: "partially_refunded", method: "card" })).toBe(true);
    expect(canRequestRefund(write, { status: "disputed", method: "card" })).toBe(false);
    expect(canRequestRefund(write, { status: "succeeded", method: "bank_transfer" })).toBe(false);
    expect(canRequestRefund(access(["payment_gateways:read"]), { status: "succeeded", method: "card" })).toBe(false);
  });

  it("valida el importe contra lo reembolsable", () => {
    expect(validateRefundAmount("", 100)).toBe("required");
    expect(validateRefundAmount("a", 100)).toBe("invalid");
    expect(validateRefundAmount("0", 100)).toBe("not_positive");
    expect(validateRefundAmount("1,01", 100)).toBe("exceeds");
    expect(validateRefundAmount("1,00", 100)).toBeNull();
  });
});
