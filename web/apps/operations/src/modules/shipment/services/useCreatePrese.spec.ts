import { describe, expect, it, vi } from "vitest";
import { effectScope } from "vue";
import { useCreatePrese } from "./useCreatePrese";

const i18n = { t: (k: string) => k, te: () => false };
const good = async () => ({
  success: true,
  data: {
    master_tracking_number: "1Z",
    pickup_reservation: { attempted: true, success: true },
  },
});

function make(generate: (id: number) => Promise<never>) {
  const scope = effectScope();
  return scope.run(() => useCreatePrese(i18n, generate as never))!;
}

describe("useCreatePrese", () => {
  it("no arranca sin la casilla de confirmación", async () => {
    const gen = vi.fn(good);
    const s = make(gen as never);
    s.init([{ id: 1 }]);
    expect(s.startable.value).toBe(false);
    await s.start();
    expect(gen).not.toHaveBeenCalled();
  });

  it("procesa de uno en uno, deja el resumen y los ids para el remitente", async () => {
    const gen = vi.fn(async (id: number) => {
      if (id === 2) throw { status: 422, code: "X" };
      return good();
    });
    const s = make(gen as never);
    s.init([{ id: 1 }, { id: 2 }, { id: 3, awb: "AWB" }]);
    s.confirmed.value = true;
    await s.start();
    expect(gen.mock.calls.map((c) => c[0])).toEqual([1, 2]);
    expect(s.phase.value).toBe("done");
    expect(s.summary.value).toMatchObject({
      created: 1,
      errors: 1,
      excluded: 1,
    });
    expect(s.senderIds.value).toEqual([1]);
  });

  it("el reintento es manual, de una fila, y solo si falló sin etiqueta", async () => {
    let n = 0;
    const gen = vi.fn(async () => {
      n++;
      if (n === 1) throw { status: 503 };
      return good();
    });
    const s = make(gen as never);
    s.init([{ id: 7 }]);
    s.confirmed.value = true;
    await s.start();
    expect(gen).toHaveBeenCalledTimes(1);
    await s.retry(7);
    expect(gen).toHaveBeenCalledTimes(2);
    expect(s.rows.value[0].state).toBe("created");
    await s.retry(7); // ya creada: no hay segundo intento
    expect(gen).toHaveBeenCalledTimes(2);
  });

  it("cancelar durante el lote deja el resto sin tocar", async () => {
    const h: { s?: ReturnType<typeof make> } = {};
    const gen = vi.fn(async () => {
      h.s?.cancel();
      return good();
    });
    const s = make(gen as never);
    h.s = s;
    s.init([{ id: 1 }, { id: 2 }]);
    s.confirmed.value = true;
    await s.start();
    expect(gen).toHaveBeenCalledTimes(1);
    expect(s.rows.value.map((r) => r.state)).toEqual(["created", "cancelled"]);
  });
});
