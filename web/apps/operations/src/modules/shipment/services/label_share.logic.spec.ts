import { describe, expect, it, vi } from "vitest";
import {
  LabelShareJobError,
  pollDelayMs,
  pollLabelShareJob,
  type LabelShareJob,
} from "./label_share.logic";

const running = (done: number, total: number): LabelShareJob => ({
  status: "running",
  progress_done: done,
  progress_total: total,
});

describe("pollDelayMs", () => {
  it("empieza rápido, crece y se queda en un tope", () => {
    expect(pollDelayMs(0)).toBeLessThan(pollDelayMs(3));
    expect(pollDelayMs(4)).toBeLessThanOrEqual(3000);
    expect(pollDelayMs(50)).toBe(3000);
  });
});

describe("pollLabelShareJob", () => {
  it("devuelve applied/skipped cuando el job termina, informando del avance", async () => {
    const statuses: LabelShareJob[] = [
      running(0, 4),
      running(2, 4),
      {
        status: "done",
        progress_done: 4,
        progress_total: 4,
        result: {
          applied: [5, 9],
          skipped: [{ id: 7, reason: "LABEL_PENDING" }],
        },
      },
    ];
    const progress: Array<[number, number]> = [];
    const sleeps: number[] = [];
    const r = await pollLabelShareJob(55, {
      status: async () => statuses.shift()!,
      sleep: async (ms) => void sleeps.push(ms),
      onProgress: (d, t) => progress.push([d, t]),
    });
    expect(r.applied).toEqual([5, 9]);
    expect(r.skipped).toEqual([{ id: 7, reason: "LABEL_PENDING" }]);
    expect(progress).toEqual([
      [0, 4],
      [2, 4],
    ]);
    expect(sleeps[1]).toBeGreaterThanOrEqual(sleeps[0]);
  });

  it("un job fallido lanza con su motivo", async () => {
    await expect(
      pollLabelShareJob(1, {
        status: async () => ({
          status: "failed",
          progress_done: 0,
          progress_total: 1,
          error_msg: "boom",
        }),
        sleep: async () => {},
      }),
    ).rejects.toMatchObject({ kind: "failed", message: "boom" });
  });

  it("404 = job no encontrado, sin reintentar", async () => {
    const status = vi.fn().mockRejectedValue({ status: 404 });
    await expect(
      pollLabelShareJob(1, { status, sleep: async () => {} }),
    ).rejects.toBeInstanceOf(LabelShareJobError);
    expect(status).toHaveBeenCalledTimes(1);
  });

  it("tolera fallos de red puntuales y se recupera", async () => {
    let n = 0;
    const r = await pollLabelShareJob(1, {
      status: async () => {
        if (++n < 3) throw { status: 503 };
        return {
          status: "done",
          progress_done: 1,
          progress_total: 1,
          result: { applied: [1], skipped: [] },
        };
      },
      sleep: async () => {},
    });
    expect(r.applied).toEqual([1]);
  });

  it("pasadas demasiadas consultas fallidas seguidas lo da por perdido", async () => {
    await expect(
      pollLabelShareJob(1, {
        status: async () => {
          throw { status: 502 };
        },
        sleep: async () => {},
        maxPollFailures: 3,
      }),
    ).rejects.toMatchObject({ kind: "lost" });
  });

  it("un error 4xx distinto de 404/429 se propaga tal cual", async () => {
    await expect(
      pollLabelShareJob(1, {
        status: async () => {
          throw { status: 403 };
        },
        sleep: async () => {},
      }),
    ).rejects.toEqual({ status: 403 });
  });

  it("agotado el tiempo máximo deja de esperar", async () => {
    await expect(
      pollLabelShareJob(1, {
        status: async () => running(0, 1),
        sleep: async () => {},
        maxWaitMs: 5000,
      }),
    ).rejects.toMatchObject({ kind: "timeout" });
  });
});
