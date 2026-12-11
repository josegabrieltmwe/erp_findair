import { afterEach, describe, expect, it, vi } from "vitest";
import {
  endUserImpersonation,
  errorKey,
  formatRemaining,
  ineligibleKey,
  listEligibleUsers,
  startUserImpersonation,
} from "./userImpersonationApi";

function mockFetch(status: number, body: unknown): ReturnType<typeof vi.fn> {
  const fn = vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }));
  vi.stubGlobal("fetch", fn);
  return fn;
}
afterEach(() => vi.unstubAllGlobals());

describe("errorKey", () => {
  it("traduce los codigos del BFF a claves i18n y no filtra el motivo del backend", () => {
    expect(errorKey("impersonation_not_allowed", 403)).toBe("err_not_allowed");
    expect(errorKey("not_tmwe", 403)).toBe("err_not_allowed");
    expect(errorKey("user_impersonation_unavailable", 404)).toBe("err_unavailable");
    expect(errorKey("rate_limited", 429)).toBe("err_rate");
    expect(errorKey("reason_invalid", 422)).toBe("err_reason");
    expect(errorKey(undefined, 429)).toBe("err_rate");
    expect(errorKey("lo_que_sea", 500)).toBe("err_generic");
  });
});

describe("ineligibleKey", () => {
  it("usa la clave del motivo conocido y una generica para el resto", () => {
    expect(ineligibleKey("target_is_tmwe_staff")).toBe("reason_target_is_tmwe_staff");
    expect(ineligibleKey("target_no_erp_access")).toBe("reason_target_no_erp_access");
    expect(ineligibleKey("algo_nuevo")).toBe("not_eligible");
    expect(ineligibleKey(null)).toBe("not_eligible");
  });
});

describe("formatRemaining", () => {
  it("mm:ss sin negativos", () => {
    expect(formatRemaining(3600, 0)).toBe("60:00");
    expect(formatRemaining(125, 0)).toBe("02:05");
    expect(formatRemaining(10, 20)).toBe("00:00");
  });
});

describe("cliente /bff/impersonation/user", () => {
  it("listEligibleUsers pide la anagrafica y normaliza los tipos", async () => {
    const fn = mockFetch(200, { users: [{ id: "900", name: "Ana", login: "ana", email: "a@x", eligible: true }] });
    const users = await listEligibleUsers(9069, "an");
    expect(String(fn.mock.calls[0]?.[0])).toBe("/bff/impersonation/user/eligible?anagrafica_id=9069&q=an");
    expect(users[0]).toMatchObject({ id: 900, eligible: true, reason: null });
  });

  it("startUserImpersonation envia user_id y motivo; un rechazo devuelve la clave de error", async () => {
    const ok = mockFetch(200, {});
    expect(await startUserImpersonation(900, "Revisar la factura")).toEqual({ ok: true });
    const init = ok.mock.calls[0]?.[1] as RequestInit;
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({ user_id: 900, reason: "Revisar la factura" });

    mockFetch(403, { code: "impersonation_not_allowed" });
    expect(await startUserImpersonation(900, "Revisar la factura")).toEqual({ ok: false, key: "err_not_allowed" });

    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("red"); }));
    expect(await startUserImpersonation(900, "Revisar la factura")).toEqual({ ok: false, key: "err_generic" });
  });

  it("endUserImpersonation: ok y 409 (ya terminada) valen; un fallo no", async () => {
    mockFetch(200, {});
    expect(await endUserImpersonation()).toBe(true);
    mockFetch(409, { code: "not_impersonating" });
    expect(await endUserImpersonation()).toBe(true);
    mockFetch(502, {});
    expect(await endUserImpersonation()).toBe(false);
  });
});
