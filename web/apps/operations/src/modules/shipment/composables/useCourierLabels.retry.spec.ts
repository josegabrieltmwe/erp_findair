import { describe, it, expect, vi } from "vitest";
import {
  isLabelPending,
  retryWhilePending,
  LABEL_RETRY,
} from "./useCourierLabels";

const pending = {
  success: false,
  errors: { code: "LABEL_PENDING", label: "wait" },
};
const ok = { success: true, labels: [1] };

describe("isLabelPending", () => {
  it("solo reconoce el código LABEL_PENDING", () => {
    expect(isLabelPending(pending)).toBe(true);
    expect(isLabelPending(ok)).toBe(false);
    expect(isLabelPending({ success: false, errors: { code: "OTHER" } })).toBe(
      false,
    );
    expect(isLabelPending({ success: false, errors: [{ message: "x" }] })).toBe(
      false,
    );
  });
});

describe("retryWhilePending", () => {
  const sleep = () => Promise.resolve();

  it("no reintenta si la primera respuesta ya está lista", async () => {
    const fn = vi.fn().mockResolvedValue(ok);
    expect(await retryWhilePending(fn, isLabelPending, { sleep })).toBe(ok);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("reintenta mientras esté pendiente y devuelve la respuesta buena", async () => {
    const fn = vi
      .fn()
      .mockResolvedValueOnce(pending)
      .mockResolvedValueOnce(pending)
      .mockResolvedValueOnce(ok);
    expect(await retryWhilePending(fn, isLabelPending, { sleep })).toBe(ok);
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it("no es infinito: se rinde tras `attempts` peticiones y devuelve la última", async () => {
    const fn = vi.fn().mockResolvedValue(pending);
    const sl = vi.fn(sleep);
    const r = await retryWhilePending(fn, isLabelPending, {
      attempts: 5,
      delayMs: 10,
      sleep: sl,
    });
    expect(r).toBe(pending);
    expect(fn).toHaveBeenCalledTimes(5);
    expect(sl).toHaveBeenCalledTimes(4);
    expect(sl).toHaveBeenCalledWith(10);
  });

  it("por defecto el tope total de espera ronda los 30 s", () => {
    expect(
      (LABEL_RETRY.attempts - 1) * LABEL_RETRY.delayMs,
    ).toBeLessThanOrEqual(30_000);
  });

  it("se corta si el usuario cierra el diálogo", async () => {
    const fn = vi.fn().mockResolvedValue(pending);
    let stop = false;
    const sl = vi.fn(async () => {
      stop = true;
    });
    await retryWhilePending(fn, isLabelPending, {
      sleep: sl,
      shouldStop: () => stop,
    });
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("un error de red se propaga sin reintentar", async () => {
    const fn = vi.fn().mockRejectedValue(new Error("red"));
    await expect(
      retryWhilePending(fn, isLabelPending, { sleep }),
    ).rejects.toThrow("red");
    expect(fn).toHaveBeenCalledTimes(1);
  });
});
