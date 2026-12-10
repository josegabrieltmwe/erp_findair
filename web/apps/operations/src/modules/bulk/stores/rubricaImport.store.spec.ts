import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";

vi.mock("../services/rubricaImport.service", () => ({
  fileToBase64: vi.fn(async () => "QQ=="),
  rubricaImportService: {
    preview: vi.fn(),
    enqueue: vi.fn(),
    jobStatus: vi.fn(),
    lists: vi.fn(),
  },
}));

import { rubricaImportService } from "../services/rubricaImport.service";
import { useRubricaImportStore } from "./rubricaImport.store";

const svc = vi.mocked(rubricaImportService);
const preview = {
  file_headers: ["nome"],
  total_rows: 3,
  valid_rows: 2,
  invalid_rows: 1,
  preview: [],
  rows: [
    { _row: 1, _valid: true, nome: "A" },
    { _row: 2, _valid: false, nome: "", _errors: ["x"] },
    { _row: 3, _valid: true, nome: "C" },
  ],
};
const done = (extra = {}) => ({
  status: "done",
  progress_done: 2,
  progress_total: 2,
  error_msg: null,
  result: { imported: 2, duplicates: 0, errors: [] },
  ...extra,
});

beforeEach(() => {
  setActivePinia(createPinia());
  vi.clearAllMocks();
  vi.useFakeTimers();
});

async function loaded() {
  svc.preview.mockResolvedValue(preview);
  const s = useRubricaImportStore();
  await s.loadFile(new File(["x"], "r.csv"));
  return s;
}

describe("useRubricaImportStore", () => {
  it("la vista previa pasa a paso 2 y separa válidas de inválidas", async () => {
    const s = await loaded();
    expect(s.step).toBe(2);
    expect(s.validRows.map((r) => r._row)).toEqual([1, 3]);
    expect(s.invalidRows).toHaveLength(1);
  });

  it("start envía SOLO las filas válidas con las opciones y termina con resultado", async () => {
    const s = await loaded();
    s.newListName = "Mi lista";
    svc.enqueue.mockResolvedValue(12);
    svc.jobStatus.mockResolvedValue(done());
    const p = s.start();
    await vi.runAllTimersAsync();
    await p;
    const [rows, opts] = svc.enqueue.mock.calls[0];
    expect(rows).toHaveLength(2);
    expect(opts).toMatchObject({
      skip_duplicates: true,
      new_list_name: "Mi lista",
    });
    expect(s.step).toBe(3);
    expect(s.result?.imported).toBe(2);
    expect(s.jobId).toBe(12);
    expect(s.running).toBe(false);
  });

  it("con lista existente no manda new_list_name", async () => {
    const s = await loaded();
    s.listId = 5;
    s.newListName = "ignorada";
    svc.enqueue.mockResolvedValue(1);
    svc.jobStatus.mockResolvedValue(done());
    const p = s.start();
    await vi.runAllTimersAsync();
    await p;
    expect(svc.enqueue.mock.calls[0][1]).toMatchObject({
      id_lista: 5,
      new_list_name: undefined,
    });
  });

  it("409 reanuda el trabajo en curso y refleja el progreso", async () => {
    const s = await loaded();
    svc.enqueue.mockRejectedValue(
      Object.assign(new Error("c"), { status: 409, details: { job_id: 30 } }),
    );
    svc.jobStatus
      .mockResolvedValueOnce(
        done({ status: "running", progress_done: 1, result: null }),
      )
      .mockResolvedValueOnce(done());
    const p = s.start();
    await vi.runAllTimersAsync();
    await p;
    expect(s.jobId).toBe(30);
    expect(s.result?.imported).toBe(2);
  });

  it("404 conserva el estado y ofrece reiniciar sin perder el job_id", async () => {
    const s = await loaded();
    svc.enqueue.mockResolvedValue(9);
    svc.jobStatus.mockRejectedValue(
      Object.assign(new Error("n"), { status: 404 }),
    );
    await s.start();
    expect(s.failure).toBe("not_found");
    expect(s.jobId).toBe(9);
    expect(s.preview).not.toBeNull();
  });

  it("failed del servidor deja el mensaje y resume() consulta el mismo job", async () => {
    const s = await loaded();
    svc.enqueue.mockResolvedValue(4);
    svc.jobStatus.mockResolvedValueOnce(
      done({ status: "failed", error_msg: "boom", result: null }),
    );
    await s.start();
    expect(s.failure).toBe("failed");
    expect(s.failureMessage).toBe("boom");
    svc.jobStatus.mockResolvedValueOnce(done());
    const p = s.resume();
    await vi.runAllTimersAsync();
    await p;
    expect(svc.enqueue).toHaveBeenCalledTimes(1);
    expect(s.result?.imported).toBe(2);
    expect(s.failure).toBeNull();
  });

  it("errores por fila del resultado se conservan", async () => {
    const s = await loaded();
    svc.enqueue.mockResolvedValue(2);
    svc.jobStatus.mockResolvedValue(
      done({
        result: {
          imported: 1,
          duplicates: 1,
          errors: [{ row: 3, error: "cap" }],
        },
      }),
    );
    const p = s.start();
    await vi.runAllTimersAsync();
    await p;
    expect(s.result?.errors).toEqual([{ row: 3, error: "cap" }]);
  });
});
