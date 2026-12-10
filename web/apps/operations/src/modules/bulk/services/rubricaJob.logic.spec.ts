import { describe, expect, it, vi } from "vitest";
import {
  errorsToCsv,
  RubricaJobError,
  runRubricaJob,
  runningJobId,
} from "./rubricaJob.logic";
import type { RubricaJobStatus } from "../rubricaTypes";

const apiErr = (status?: number, details?: unknown) =>
  Object.assign(new Error("x"), { status, details });
const st = (
  s: string,
  done = 0,
  total = 10,
  extra: Partial<RubricaJobStatus> = {},
): RubricaJobStatus => ({
  status: s,
  progress_done: done,
  progress_total: total,
  result: null,
  error_msg: null,
  ...extra,
});
const sleep = vi.fn(async () => {});

describe("runRubricaJob", () => {
  it("encola, informa del progreso y devuelve el resultado", async () => {
    const seen: number[][] = [];
    const states = [
      st("pending"),
      st("running", 5),
      st("done", 10, 10, {
        result: {
          imported: 8,
          duplicates: 1,
          errors: [{ row: 3, error: "cap" }],
        },
      }),
    ];
    const r = await runRubricaJob({
      enqueue: async () => 77,
      status: async () => states.shift()!,
      sleep,
      onProgress: (d, t) => seen.push([d, t]),
    });
    expect(r.jobId).toBe(77);
    expect(r.imported).toBe(8);
    expect(r.duplicates).toBe(1);
    expect(r.errors).toEqual([{ row: 3, error: "cap" }]);
    expect(seen).toEqual([
      [0, 10],
      [5, 10],
    ]);
  });

  it("adopta el trabajo en curso ante un 409 en vez de duplicar", async () => {
    const enqueue = vi.fn(async () => {
      throw apiErr(409, {
        error: { details: { job_id: 41 } },
      });
    });
    const onJob = vi.fn();
    const r = await runRubricaJob({
      enqueue,
      status: async () =>
        st("done", 1, 1, {
          result: { imported: 1, duplicates: 0, errors: [] },
        }),
      sleep,
      onJob,
    });
    expect(enqueue).toHaveBeenCalledTimes(1);
    expect(onJob).toHaveBeenCalledWith(41);
    expect(r.jobId).toBe(41);
  });

  it("un rechazo 4xx distinto de 409 se propaga", async () => {
    await expect(
      runRubricaJob({
        enqueue: async () => {
          throw apiErr(422);
        },
        status: async () => st("done"),
        sleep,
      }),
    ).rejects.toMatchObject({ status: 422 });
  });

  it("reanuda un job existente sin encolar", async () => {
    const enqueue = vi.fn(async () => 1);
    const r = await runRubricaJob(
      {
        enqueue,
        status: async () =>
          st("done", 2, 2, {
            result: { imported: 2, duplicates: 0, errors: [] },
          }),
        sleep,
      },
      9,
    );
    expect(enqueue).not.toHaveBeenCalled();
    expect(r.jobId).toBe(9);
  });

  it("reintenta los fallos de red al consultar y sigue", async () => {
    let n = 0;
    const r = await runRubricaJob({
      enqueue: async () => 5,
      status: async () => {
        if (n++ < 2) throw apiErr(0);
        return st("done", 1, 1, {
          result: { imported: 1, duplicates: 0, errors: [] },
        });
      },
      sleep,
    });
    expect(r.imported).toBe(1);
  });

  it("404 al consultar → not_found con el job_id", async () => {
    await expect(
      runRubricaJob({
        enqueue: async () => 6,
        status: async () => {
          throw apiErr(404);
        },
        sleep,
      }),
    ).rejects.toMatchObject({ kind: "not_found", jobId: 6 });
  });

  it("job failed → RubricaJobError failed con el mensaje", async () => {
    const p = runRubricaJob({
      enqueue: async () => 8,
      status: async () => st("failed", 0, 10, { error_msg: "boom" }),
      sleep,
    });
    await expect(p).rejects.toBeInstanceOf(RubricaJobError);
    await expect(p).rejects.toMatchObject({
      kind: "failed",
      message: "boom",
      jobId: 8,
    });
  });

  it("demasiados fallos seguidos → lost", async () => {
    await expect(
      runRubricaJob({
        enqueue: async () => 3,
        status: async () => {
          throw apiErr(503);
        },
        sleep,
        maxPollFailures: 2,
      }),
    ).rejects.toMatchObject({ kind: "lost", jobId: 3 });
  });
});

describe("runningJobId", () => {
  it("lee el job_id de las formas de cuerpo conocidas y solo con 409", () => {
    expect(runningJobId(apiErr(409, { job_id: 4 }))).toBe(4);
    expect(runningJobId(apiErr(409, { details: { job_id: 5 } }))).toBe(5);
    expect(runningJobId(apiErr(500, { job_id: 4 }))).toBe(0);
    expect(runningJobId(null)).toBe(0);
  });
});

describe("errorsToCsv", () => {
  it("escapa comillas", () => {
    expect(errorsToCsv([{ row: 2, error: 'dice "hola"' }])).toBe(
      'row,error\r\n2,"dice ""hola"""',
    );
  });
});
