import { afterEach, describe, expect, it, vi } from "vitest";
import {
  endUserImpersonation,
  errorKey,
  formatRemaining,
  ineligibleKey,
  listEligibleUsers,
  listFindairClients,
  openFindairWithTicket,
  requestFindairTicket,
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

describe("entrada a FindAir con ticket", () => {
  it("listFindairClients pide el usuario y normaliza los tipos", async () => {
    const fn = mockFetch(200, { clients: [{ id: "40", name: "FindAir Care4Cargo", origin: "https://care4cargo.findair.net" }, { id: 0, name: "x" }] });
    const clients = await listFindairClients(900);
    expect(String(fn.mock.calls[0]?.[0])).toBe("/bff/impersonation/user/findair-clients?user_id=900");
    expect(clients).toEqual([{ id: 40, name: "FindAir Care4Cargo", origin: "https://care4cargo.findair.net" }]);
    mockFetch(500, {});
    await expect(listFindairClients(900)).rejects.toThrow();
  });

  it("requestFindairTicket envia usuario, client y motivo, y devuelve el ticket", async () => {
    const ok = mockFetch(200, { ticket: "T", entry_url: "https://x.findair.net/?action=impersonate", expires_in: 60 });
    const r = await requestFindairTicket(900, 40, "Revisar la reserva");
    expect(r).toEqual({ ok: true, ticket: "T", entry_url: "https://x.findair.net/?action=impersonate", expires_in: 60 });
    const init = ok.mock.calls[0]?.[1] as RequestInit;
    expect(String(ok.mock.calls[0]?.[0])).toBe("/bff/impersonation/user/findair");
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({ user_id: 900, client_id: 40, reason: "Revisar la reserva" });
  });

  it("requestFindairTicket traduce los rechazos y no devuelve nunca un ticket parcial", async () => {
    mockFetch(403, { code: "impersonation_not_allowed" });
    expect(await requestFindairTicket(900, 40, "Revisar la reserva")).toEqual({ ok: false, key: "err_not_allowed" });
    mockFetch(422, { code: "reason_invalid" });
    expect(await requestFindairTicket(900, 40, "corto")).toEqual({ ok: false, key: "err_reason" });
    mockFetch(200, { entry_url: "https://x.findair.net/" });
    expect(await requestFindairTicket(900, 40, "Revisar la reserva")).toMatchObject({ ok: false });
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("red"); }));
    expect(await requestFindairTicket(900, 40, "Revisar la reserva")).toEqual({ ok: false, key: "err_generic" });
  });

  function fakeDoc() {
    const log: { submitted: Array<{ method: string; action: string; target: string; rel: string; fields: Record<string, string> }>; appended: number; removed: number } = { submitted: [], appended: 0, removed: 0 };
    const doc = {
      body: {
        appendChild: () => { log.appended += 1; },
        removeChild: () => { log.removed += 1; },
      },
      createElement: (tag: string) => {
        if (tag === "form") {
          const form: Record<string, unknown> = { style: {}, children: [] as Array<{ name: string; value: string }> };
          form.appendChild = (c: { name: string; value: string }) => (form.children as unknown[]).push(c);
          form.submit = () => {
            const fields: Record<string, string> = {};
            for (const c of form.children as Array<{ name: string; value: string }>) fields[c.name] = c.value;
            log.submitted.push({ method: String(form.method), action: String(form.action), target: String(form.target), rel: String(form.rel), fields });
          };
          return form;
        }
        return {};
      },
    };
    return { doc: doc as unknown as Document, log };
  }

  it("openFindairWithTicket hace un POST de formulario a una ventana nueva con el ticket en el cuerpo, nunca en la URL", () => {
    const { doc, log } = fakeDoc();
    expect(openFindairWithTicket("https://care4cargo.findair.net/?action=impersonate", "TICKET", doc)).toBe(true);
    expect(log.submitted).toHaveLength(1);
    const f = log.submitted[0];
    expect(f?.method).toBe("POST");
    expect(f?.target).toBe("_blank");
    expect(f?.rel).toBe("noopener");
    expect(f?.fields).toEqual({ ticket: "TICKET" });
    expect(f?.action).not.toContain("TICKET");
    expect(log.appended).toBe(1);
    expect(log.removed).toBe(1);
  });

  it("openFindairWithTicket rechaza URLs que no son https o no validas", () => {
    for (const bad of ["http://x.findair.net/", "javascript:alert(1)", "no es una url", "//x.findair.net/"]) {
      const { doc, log } = fakeDoc();
      expect(openFindairWithTicket(bad, "T", doc)).toBe(false);
      expect(log.submitted).toEqual([]);
    }
  });
});
