import { describe, expect, it } from "vitest";
import {
  buildRows,
  canRetry,
  classifyFailure,
  classifyResponse,
  excludeReason,
  idsForSender,
  runOne,
  runSequential,
  summarize,
  type LabelResponse,
  type PreseRow,
  type RunDeps,
} from "./createPrese.logic";

const ok = (pickup?: object | null): LabelResponse => ({
  success: true,
  data: {
    master_tracking_number: "1Z",
    ...(pickup === undefined ? {} : { pickup_reservation: pickup as never }),
  },
});

describe("elegibilidad", () => {
  it("excluye lo que no es recogida del proveedor nueva o ya tiene AWB", () => {
    expect(excludeReason({ id: 1, presa_fornitore: "N" })).toBe(
      "NO_SUPPLIER_PICKUP",
    );
    expect(
      excludeReason({ id: 1, presa_fornitore: "S", presa_stato: "C" }),
    ).toBe("PICKUP_NOT_NEW");
    expect(
      excludeReason({
        id: 1,
        presa_fornitore: "S",
        presa_stato: "N",
        awb: "1Z999",
      }),
    ).toBe("HAS_AWB");
    expect(
      excludeReason({ id: 1, presa_fornitore: "S", presa_stato: "N", awb: "" }),
    ).toBeNull();
  });
  it("lo que la fila no trae lo decide el API", () => {
    expect(excludeReason({ id: 1 })).toBeNull();
  });
  it("buildRows quita duplicados e ids inválidos y marca excluidos", () => {
    const rows = buildRows([
      { id: 1 },
      { id: 1 },
      { id: 0 },
      { id: 2, awb: "X" },
    ]);
    expect(rows.map((r) => [r.id, r.state])).toEqual([
      [1, "pending"],
      [2, "excluded"],
    ]);
    expect(rows[1].hasLabel).toBe(true);
  });
});

describe("clasificación de resultados", () => {
  it("etiqueta + recogida reservada = presa creada", () => {
    expect(
      classifyResponse(
        ok({ attempted: true, success: true, pickup_code: "PK" }),
      ),
    ).toMatchObject({
      state: "created",
      pickupCode: "PK",
      hasLabel: true,
    });
  });
  it("recogida fallida: la etiqueta vale, la presa no, con el motivo", () => {
    expect(
      classifyResponse(
        ok({ attempted: true, success: false, error: "Cut-off" }),
      ),
    ).toMatchObject({
      state: "label_no_pickup",
      reason: "PICKUP_FAILED",
      message: "Cut-off",
      hasLabel: true,
    });
  });
  it("sin pickup_reservation: no se afirma que haya presa", () => {
    expect(classifyResponse(ok())).toMatchObject({
      state: "label_no_pickup",
      reason: "PICKUP_UNCONFIRMED",
    });
  });
  it("200 sin AWB es un error sin etiqueta", () => {
    expect(
      classifyResponse({
        success: true,
        data: { master_tracking_number: null },
      }),
    ).toMatchObject({
      state: "error",
      hasLabel: false,
    });
  });
  it("409 = ya tenía etiqueta; otro fallo = error reintentable a mano", () => {
    expect(
      classifyFailure({ status: 409, code: "LABEL_ALREADY_GENERATED" }),
    ).toMatchObject({ state: "already", hasLabel: true });
    expect(classifyFailure({ status: 422, code: "X" })).toMatchObject({
      state: "error",
      hasLabel: false,
    });
  });
});

function deps(
  generate: RunDeps["generate"],
  cancelAfter = Infinity,
): RunDeps & { calls: number[]; inflight: number; maxInflight: number } {
  const d = {
    calls: [] as number[],
    inflight: 0,
    maxInflight: 0,
    generate: async (id: number) => {
      d.calls.push(id);
      d.inflight++;
      d.maxInflight = Math.max(d.maxInflight, d.inflight);
      try {
        return await generate(id);
      } finally {
        d.inflight--;
      }
    },
    describeError: (e: unknown) => ({
      status: (e as { status?: number }).status,
      code: (e as { code?: string }).code,
      message: "m",
    }),
    shouldCancel: () => d.calls.length >= cancelAfter,
    onUpdate: () => {},
  };
  return d;
}

describe("ejecución secuencial", () => {
  it("un envío cada vez y en orden", async () => {
    const rows = buildRows([{ id: 1 }, { id: 2 }, { id: 3 }]);
    const d = deps(async () => ok({ attempted: true, success: true }));
    await runSequential(rows, d);
    expect(d.calls).toEqual([1, 2, 3]);
    expect(d.maxInflight).toBe(1);
    expect(idsForSender(rows)).toEqual([1, 2, 3]);
  });
  it("un error no detiene el lote y no se reintenta solo", async () => {
    const rows = buildRows([{ id: 1 }, { id: 2 }, { id: 3 }]);
    const d = deps(async (id) => {
      if (id === 2) throw { status: 503, code: "COURIER_UNAVAILABLE" };
      return ok({ attempted: true, success: true });
    });
    await runSequential(rows, d);
    expect(d.calls).toEqual([1, 2, 3]); // el 2 se llamó UNA vez
    expect(rows.map((r) => r.state)).toEqual(["created", "error", "created"]);
    expect(canRetry(rows[1])).toBe(true);
    expect(idsForSender(rows)).toEqual([1, 3]);
  });
  it("cancelar para tras el envío en curso y marca el resto", async () => {
    const rows = buildRows([{ id: 1 }, { id: 2 }, { id: 3 }]);
    const d = deps(async () => ok({ attempted: true, success: true }), 1);
    await runSequential(rows, d);
    expect(d.calls).toEqual([1]);
    expect(rows.map((r) => r.state)).toEqual([
      "created",
      "cancelled",
      "cancelled",
    ]);
  });
  it("no llama al API por los excluidos", async () => {
    const rows = buildRows([{ id: 1, awb: "X" }, { id: 2 }]);
    const d = deps(async () => ok({ attempted: true, success: true }));
    await runSequential(rows, d);
    expect(d.calls).toEqual([2]);
  });
  it("reintento manual solo de fallos sin etiqueta; con etiqueta no", async () => {
    const withLabel: PreseRow = {
      id: 5,
      state: "label_no_pickup",
      hasLabel: true,
    };
    const failed: PreseRow = { id: 6, state: "error", hasLabel: false };
    expect(canRetry(withLabel)).toBe(false);
    expect(canRetry(failed)).toBe(true);
    const d = deps(async () => ok({ attempted: true, success: true }));
    await runOne(failed, d);
    expect(failed.state).toBe("created");
    expect(d.calls).toEqual([6]);
  });
  it("resumen", () => {
    const rows = buildRows([{ id: 1 }, { id: 2, awb: "X" }]);
    rows[0].state = "created";
    expect(summarize(rows)).toMatchObject({
      created: 1,
      excluded: 1,
      errors: 0,
    });
  });
});
