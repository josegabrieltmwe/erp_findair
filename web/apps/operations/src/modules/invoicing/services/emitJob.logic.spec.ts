import { describe, expect, it, vi } from "vitest";
import { runEmitJob, runningJobId, type EmitJobStatus } from "./emitJob.logic";

const api = (status?: number, errorCode?: string, payload?: unknown) =>
  Object.assign(new Error("x"), { status, errorCode, payload });
const st = (
  s: string,
  done = 0,
  total = 5,
  extra: Partial<EmitJobStatus> = {},
): EmitJobStatus => ({
  status: s,
  progress_done: done,
  progress_total: total,
  errors: 0,
  result: null,
  error_msg: null,
  ...extra,
});
const sleep = vi.fn(async () => {});

describe("runEmitJob", () => {
  it("encola, informa del avance y devuelve el resultado", async () => {
    const seen: number[][] = [];
    const states = [
      st("pending"),
      st("running", 10),
      st("done", 5, 5, {
        result: {
          generated: [{ id_fattura: 1 }],
          errors: [],
          skipped: [],
          warnings: ["w"],
        },
      }),
    ];
    const r = await runEmitJob({
      enqueue: async () => 7,
      status: async () => states.shift()!,
      sleep,
      onProgress: (d, t) => seen.push([d, t]),
    });
    expect(r.jobId).toBe(7);
    expect(r.generated).toHaveLength(1);
    expect(r.warnings).toEqual(["w"]);
    expect(seen).toEqual([
      [0, 5],
      [10, 5],
    ]);
  });

  it("un fallo de red al consultar se reintenta y no es incierto", async () => {
    let n = 0;
    const r = await runEmitJob({
      enqueue: async () => 3,
      status: async () => {
        if (++n <= 2) throw api(undefined);
        return st("done", 1, 1, {
          result: { generated: [], errors: [], skipped: [] },
        });
      },
      sleep,
    });
    expect(r.jobId).toBe(3);
    expect(n).toBe(3);
  });

  it("demasiados fallos seguidos al consultar = incierto (error sin status)", async () => {
    await expect(
      runEmitJob({
        enqueue: async () => 3,
        status: async () => {
          throw api(undefined);
        },
        sleep,
        maxPollFailures: 3,
      }),
    ).rejects.not.toHaveProperty("status");
  });

  it("encolar con corte se repite y adopta el trabajo si ya existía (409)", async () => {
    const calls: string[] = [];
    const enqueue = vi.fn(async () => {
      calls.push("e");
      if (calls.length === 1) throw api(undefined);
      throw api(409, "BILLING_JOB_ALREADY_RUNNING", {
        error: { details: { job_id: 42 } },
      });
    });
    const r = await runEmitJob({
      enqueue,
      status: async () =>
        st("done", 1, 1, {
          result: { generated: [], errors: [], skipped: [] },
        }),
      sleep,
    });
    expect(r.jobId).toBe(42);
    expect(enqueue).toHaveBeenCalledTimes(2);
  });

  it("un 4xx al encolar es un rechazo cierto y no se repite", async () => {
    const enqueue = vi.fn(async () => {
      throw api(422, "INVOICE_DATE_NOT_CHRONOLOGICAL");
    });
    await expect(
      runEmitJob({ enqueue, status: async () => st("done"), sleep }),
    ).rejects.toMatchObject({ status: 422 });
    expect(enqueue).toHaveBeenCalledTimes(1);
  });

  it("trabajo failed o desaparecido = incierto", async () => {
    await expect(
      runEmitJob({
        enqueue: async () => 1,
        status: async () => st("failed", 0, 5, { error_msg: "boom" }),
        sleep,
      }),
    ).rejects.not.toHaveProperty("status");
    await expect(
      runEmitJob({
        enqueue: async () => 1,
        status: async () => {
          throw api(404, "JOB_NOT_FOUND");
        },
        sleep,
      }),
    ).rejects.not.toHaveProperty("status");
  });

  it("adopta un trabajo ya conocido sin encolar de nuevo", async () => {
    const enqueue = vi.fn(async () => 99);
    const r = await runEmitJob(
      {
        enqueue,
        status: async () =>
          st("done", 1, 1, {
            result: {
              generated: [],
              errors: [],
              skipped: [],
              aborted: "db",
              not_processed: 4,
            },
          }),
        sleep,
      },
      11,
    );
    expect(enqueue).not.toHaveBeenCalled();
    expect(r.jobId).toBe(11);
    expect(r.aborted).toBe("db");
    expect(r.not_processed).toBe(4);
  });
});

describe("runningJobId", () => {
  it("lee el id de error.details, details o la raíz; 0 en otro caso", () => {
    expect(
      runningJobId(api(409, "BILLING_JOB_ALREADY_RUNNING", { job_id: 5 })),
    ).toBe(5);
    expect(
      runningJobId(
        api(409, "BILLING_JOB_ALREADY_RUNNING", { details: { job_id: 6 } }),
      ),
    ).toBe(6);
    expect(runningJobId(api(409, "OTHER", { job_id: 5 }))).toBe(0);
    expect(runningJobId(null)).toBe(0);
  });
});
