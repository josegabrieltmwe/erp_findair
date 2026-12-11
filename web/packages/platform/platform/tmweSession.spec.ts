import { afterEach, describe, expect, it } from "vitest";
import { canStartUserImpersonation, isRealTmweUser, isTmweWithoutImpersonation, isUserImpersonation, listViewMode, userImpersonation } from "./tmweSession";

function setBootstrap(v: Record<string, unknown> | undefined): void {
  (globalThis as unknown as { window?: unknown }).window =
    v === undefined ? undefined : { __TMWE_OPERATIONS__: v };
}
afterEach(() => setBootstrap(undefined));

describe("isTmweWithoutImpersonation (N15, collaudo 16/11)", () => {
  it("TMWE sin suplantar: true", () => {
    setBootstrap({ isTmwe: true });
    expect(isTmweWithoutImpersonation()).toBe(true);
  });

  it("TMWE suplantando a un partner: false (toma las caracteristicas del partner)", () => {
    setBootstrap({ isTmwe: true, impersonating: true });
    expect(isTmweWithoutImpersonation()).toBe(false);
    // El usuario real sigue siendo TMWE (para que el selector de partner no desaparezca).
    expect(isRealTmweUser()).toBe(true);
  });

  it("partner (no TMWE), con o sin bootstrap: false", () => {
    setBootstrap({ isTmwe: false });
    expect(isTmweWithoutImpersonation()).toBe(false);
    setBootstrap(undefined);
    expect(isTmweWithoutImpersonation()).toBe(false);
    expect(listViewMode()).toBeUndefined();
  });
});

describe("suplantacion de USUARIO", () => {
  const info = {
    active: true,
    actor: { name: "Jose Admin", username: "jose" },
    target: { id: 900, name: "Ana Cliente", anagrafica_id: 9069 },
    started_at: 1000,
    expires_at: 4600,
  };

  it("sin suplantacion: no hay info y el personal TMWE real puede iniciarla", () => {
    setBootstrap({ isTmwe: true, userImpersonation: null });
    expect(userImpersonation()).toBeNull();
    expect(isUserImpersonation()).toBe(false);
    expect(canStartUserImpersonation()).toBe(true);
  });

  it("suplantando: el contexto es el del suplantado (isTmwe false) y no se ofrece suplantar de nuevo", () => {
    setBootstrap({ isTmwe: false, userImpersonation: info });
    expect(isUserImpersonation()).toBe(true);
    expect(userImpersonation()?.target.name).toBe("Ana Cliente");
    expect(canStartUserImpersonation()).toBe(false);
  });

  it("aunque el bootstrap marcara isTmwe a la vez, una suplantacion en curso impide encadenar otra", () => {
    setBootstrap({ isTmwe: true, userImpersonation: info });
    expect(canStartUserImpersonation()).toBe(false);
  });

  it("un partner normal o sin bootstrap no puede iniciarla", () => {
    setBootstrap({ isTmwe: false });
    expect(canStartUserImpersonation()).toBe(false);
    setBootstrap(undefined);
    expect(canStartUserImpersonation()).toBe(false);
    expect(userImpersonation()).toBeNull();
  });
});
