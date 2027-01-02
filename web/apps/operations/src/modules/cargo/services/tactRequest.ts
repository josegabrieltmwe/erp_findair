import { awaitQueued } from "@shared/async/awaitQueued";
import { http } from "./http";

/**
 * POST /api_cargo_tact_update sin retener el BFF (PLAN_MIGRACION_RPC_DEMONIO.md R2, contrato P113): se pide con
 * `async: true`; si el API lo encarga al demonio responde `{data: {status: "waiting", request_id}}` y aquí se consulta
 * GET /api_cargo_tact_state hasta tener la misma respuesta (o el mismo error HTTP) que daría el POST síncrono. Sin
 * interruptor o demonio el API responde directamente y esto no cambia nada.
 */
const STATE = "/api_cargo_tact_state";
/** El API da la consulta por vencida a los 45 s. */
const MAX_WAIT_MS = 50_000;

export async function requestTact<T>(body: Record<string, unknown>): Promise<T> {
  const first = await http<T>("/api_cargo_tact_update", { method: "POST", body: { ...body, async: true } });
  return awaitQueued<T>(
    first,
    (request_id) => http<T>(STATE, { method: "GET", query: { request_id } }),
    MAX_WAIT_MS,
    { timeoutMessage: "TACT did not answer in time" },
  );
}
