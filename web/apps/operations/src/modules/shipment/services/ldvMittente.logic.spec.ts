import { describe, expect, it, vi } from "vitest";
import {
  LdvJobError,
  buildPayload,
  canSend,
  includedRows,
  isValidEmail,
  normalizeEmails,
  rowsFromPreview,
  runLdvJob,
  runningJobId,
  type LdvJobStatus,
} from "./ldvMittente.logic";

const items = [
  {
    id: 1,
    ready: true,
    reason: null,
    to: "a@x.it",
    already_sent_at: null,
    id_cliente: 5,
  },
  {
    id: 2,
    ready: false,
    reason: "PICKUP_NOT_CONFIRMED",
    to: "b@x.it",
    already_sent_at: null,
    id_cliente: 5,
  },
  {
    id: 3,
    ready: true,
    reason: null,
    to: "",
    already_sent_at: "2026-12-01 10:00:00",
    id_cliente: 6,
  },
];

describe("emails", () => {
  it("valida y normaliza listas sin duplicados", () => {
    expect(isValidEmail("a@x.it")).toBe(true);
    expect(isValidEmail("basura")).toBe(false);
    expect(normalizeEmails(["A@x.it, a@X.it; b@y.com", " ", "c@z.es"])).toEqual(
      ["A@x.it", "b@y.com", "c@z.es"],
    );
  });
});

describe("filas y envío", () => {
  it("excluye las no listas y exige destinatario válido en las incluidas", () => {
    const rows = rowsFromPreview(items);
    expect(includedRows(rows).map((r) => r.id)).toEqual([1, 3]);
    expect(rows[1].reason).toBe("PICKUP_NOT_CONFIRMED");
    expect(canSend(rows, [], true)).toBe(false); // la 3 no tiene destinatario
    rows[2].to = ["nuevo@x.it"];
    expect(canSend(rows, [], true)).toBe(true);
    expect(canSend(rows, [], false)).toBe(false); // sin confirmar
    rows[2].to = ["roto"];
    expect(canSend(rows, [], true)).toBe(false);
  });

  it("copias inválidas bloquean el envío", () => {
    const rows = rowsFromPreview([items[0]]);
    expect(canSend(rows, ["ok@x.it"], true)).toBe(true);
    expect(canSend(rows, ["roto"], true)).toBe(false);
  });

  it("el payload lleva solo las filas listas, con el destinatario editado, y las copias", () => {
    const rows = rowsFromPreview(items);
    rows[0].to = ["editado@x.it", "EDITADO@x.it"];
    rows[2].to = ["c@x.it"];
    expect(buildPayload(rows, ["cc@x.it", "CC@x.it"])).toEqual({
      items: [
        { id: 1, to: ["editado@x.it"] },
        { id: 3, to: ["c@x.it"] },
      ],
      cc: ["cc@x.it"],
    });
  });
});

describe("runningJobId (409)", () => {
  it("acepta details o payload, en la raíz o anidado", () => {
    expect(runningJobId({ status: 409, details: { job_id: 7 } })).toBe(7);
    expect(
      runningJobId({
        status: 409,
        payload: { error: { details: { job_id: 8 } } },
      }),
    ).toBe(8);
    expect(
      runningJobId({ status: 409, details: { details: { job_id: 9 } } }),
    ).toBe(9);
    expect(runningJobId({ status: 500, details: { job_id: 7 } })).toBe(0);
  });
});

const st = (o: Partial<LdvJobStatus>): LdvJobStatus => ({
  status: "running",
  progress_done: 0,
  progress_total: 2,
  ...o,
});

describe("runLdvJob", () => {
  const sleep = vi.fn(async () => {});

  it("sondea con progreso y devuelve enviadas y omitidas", async () => {
    const progress: number[][] = [];
    const status = vi
      .fn()
      .mockResolvedValueOnce(st({ progress_done: 1 }))
      .mockResolvedValueOnce(
        st({
          status: "done",
          result: {
            applied: [{ id: 1, sent_to: "a@x.it" }],
            skipped: [{ id: 3, reason: "NO_RECIPIENT" }],
          },
        }),
      );
    const r = await runLdvJob({
      enqueue: async () => 11,
      status,
      sleep,
      onProgress: (d, t) => progress.push([d, t]),
    });
    expect(r).toEqual({
      applied: [{ id: 1, sent_to: "a@x.it" }],
      skipped: [{ id: 3, reason: "NO_RECIPIENT" }],
      jobId: 11,
    });
    expect(progress).toEqual([[1, 2]]);
  });

  it("adopta el trabajo activo de un 409 en vez de duplicar", async () => {
    const status = vi
      .fn()
      .mockResolvedValue(
        st({ status: "done", result: { applied: [], skipped: [] } }),
      );
    const r = await runLdvJob({
      enqueue: async () => {
        throw { status: 409, details: { job_id: 42 } };
      },
      status,
      sleep,
    });
    expect(r.jobId).toBe(42);
    expect(status).toHaveBeenCalledWith(42);
  });

  it("un error de encolado distinto del 409 se propaga", async () => {
    await expect(
      runLdvJob({
        enqueue: async () => {
          throw { status: 403 };
        },
        status: vi.fn(),
        sleep,
      }),
    ).rejects.toEqual({ status: 403 });
  });

  it("404 y failed se propagan con el job_id; un corte de red se reintenta", async () => {
    await expect(
      runLdvJob({
        enqueue: async () => 5,
        status: async () => {
          throw { status: 404 };
        },
        sleep,
      }),
    ).rejects.toMatchObject({ kind: "not_found", jobId: 5 });
    await expect(
      runLdvJob({
        enqueue: async () => 6,
        status: async () => st({ status: "failed", error_msg: "boom" }),
        sleep,
      }),
    ).rejects.toBeInstanceOf(LdvJobError);
    const status = vi
      .fn()
      .mockRejectedValueOnce({ status: 502 })
      .mockResolvedValueOnce(
        st({ status: "done", result: { applied: [], skipped: [] } }),
      );
    const r = await runLdvJob({ enqueue: async () => 7, status, sleep });
    expect(r.jobId).toBe(7);
  });

  it("retoma un trabajo ya encolado sin volver a encolar", async () => {
    const enqueue = vi.fn();
    const r = await runLdvJob(
      {
        enqueue,
        status: async () =>
          st({ status: "done", result: { applied: [], skipped: [] } }),
        sleep,
      },
      99,
    );
    expect(enqueue).not.toHaveBeenCalled();
    expect(r.jobId).toBe(99);
  });
});
