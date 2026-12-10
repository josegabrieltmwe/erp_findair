import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./ldvMittente.service", () => ({
  ldvMittenteService: {
    preview: vi.fn(),
    enqueue: vi.fn(),
    jobStatus: vi.fn(),
  },
}));

import { ldvMittenteService } from "./ldvMittente.service";
import { useLdvMittenteSend } from "./useLdvMittenteSend";

const svc = vi.mocked(ldvMittenteService);
const preview = {
  items: [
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
      ready: true,
      reason: null,
      to: "",
      already_sent_at: null,
      id_cliente: 5,
    },
    {
      id: 3,
      ready: false,
      reason: "NO_PICKUP",
      to: "",
      already_sent_at: null,
      id_cliente: 6,
    },
  ],
  contacts: {
    "5": [{ id: 1, name: "Ana", role: "Logística", email: "ana@x.it" }],
  },
};

describe("useLdvMittenteSend", () => {
  beforeEach(() => vi.resetAllMocks());

  it("abre con la vista previa; el envío exige destinatario en cada fila lista y confirmación", async () => {
    svc.preview.mockResolvedValue(preview);
    const s = useLdvMittenteSend(async () => {});
    await s.open([1, 2, 3]);
    expect(s.phase.value).toBe("edit");
    expect(s.excluded.value.map((r) => r.id)).toEqual([3]);
    expect(s.sendable.value).toBe(false);
    s.addRecipient("ana@x.it", { idCliente: 5 }); // a todas las del cliente
    s.confirmed.value = true;
    expect(s.rows.value[0].to).toEqual(["a@x.it", "ana@x.it"]);
    expect(s.rows.value[1].to).toEqual(["ana@x.it"]);
    expect(s.sendable.value).toBe(true);
  });

  it("envía items con el destinatario editado y las copias, sondea y deja el resultado", async () => {
    svc.preview.mockResolvedValue(preview);
    svc.enqueue.mockResolvedValue(10);
    svc.jobStatus
      .mockResolvedValueOnce({
        status: "running",
        progress_done: 1,
        progress_total: 2,
      })
      .mockResolvedValueOnce({
        status: "done",
        progress_done: 2,
        progress_total: 2,
        result: {
          applied: [{ id: 1, sent_to: "z@x.it" }],
          skipped: [{ id: 2, reason: "PICKUP_NOT_CONFIRMED" }],
        },
      });
    const s = useLdvMittenteSend(async () => {});
    await s.open([1, 2, 3]);
    s.setTo(1, ["z@x.it"]);
    s.addRecipient("ana@x.it", { id: 2 });
    s.addCc("copia@x.it");
    s.confirmed.value = true;
    await s.send();
    expect(svc.enqueue).toHaveBeenCalledWith(
      [
        { id: 1, to: ["z@x.it"] },
        { id: 2, to: ["ana@x.it"] },
      ],
      ["copia@x.it"],
    );
    expect(s.phase.value).toBe("done");
    expect(s.result.value?.skipped).toEqual([
      { id: 2, reason: "PICKUP_NOT_CONFIRMED" },
    ]);
  });

  it("no envía si falta confirmar", async () => {
    svc.preview.mockResolvedValue(preview);
    const s = useLdvMittenteSend(async () => {});
    await s.open([1]);
    s.setTo(2, ["b@x.it"]);
    await s.send();
    expect(svc.enqueue).not.toHaveBeenCalled();
  });

  it("un 404 del sondeo conserva el job_id y permite volver a consultar", async () => {
    svc.preview.mockResolvedValue({ items: [preview.items[0]], contacts: {} });
    svc.enqueue.mockResolvedValue(10);
    svc.jobStatus.mockRejectedValueOnce({ status: 404 }).mockResolvedValueOnce({
      status: "done",
      progress_done: 1,
      progress_total: 1,
      result: { applied: [{ id: 1, sent_to: "a@x.it" }], skipped: [] },
    });
    const s = useLdvMittenteSend(async () => {});
    await s.open([1]);
    s.confirmed.value = true;
    await s.send();
    expect(s.phase.value).toBe("error");
    expect(s.errorKind.value).toBe("not_found");
    expect(s.jobId.value).toBe(10);
    expect(s.rows.value).toHaveLength(1);
    await s.retryPolling();
    expect(s.phase.value).toBe("done");
    expect(svc.enqueue).toHaveBeenCalledTimes(1);
  });

  it("un 409 retoma el job activo", async () => {
    svc.preview.mockResolvedValue({ items: [preview.items[0]], contacts: {} });
    svc.enqueue.mockRejectedValue({ status: 409, details: { job_id: 77 } });
    svc.jobStatus.mockResolvedValue({
      status: "done",
      progress_done: 1,
      progress_total: 1,
      result: { applied: [], skipped: [] },
    });
    const s = useLdvMittenteSend(async () => {});
    await s.open([1]);
    s.confirmed.value = true;
    await s.send();
    expect(s.jobId.value).toBe(77);
    expect(s.phase.value).toBe("done");
  });

  it("fallo de la vista previa", async () => {
    svc.preview.mockRejectedValue(new Error("x"));
    const s = useLdvMittenteSend(async () => {});
    await s.open([1]);
    expect(s.phase.value).toBe("error");
    expect(s.errorKind.value).toBe("preview");
  });
});
