import { awaitQueued, type AwaitQueuedOptions } from "./awaitQueued";
import { fetchAsyncRequest, type AsyncRequestState } from "./asyncRequest";

/**
 * Espera una petición encargada al demonio cuyo resultado ya lo escribió el propio demonio (p. ej. el recálculo de
 * precio): se sondea `api_async_request` hasta que deja de estar en curso y se devuelve su estado final
 * (`done` | `failed` | `expired` | `cancelled`). Reutiliza awaitQueued (plazo, cancelación al abortar).
 */
export async function awaitAsyncRequest(
  requestId: number,
  pollAfterMs = 1500,
  maxWaitMs = 100_000,
  opts: AwaitQueuedOptions = {},
): Promise<AsyncRequestState> {
  type Step = { data: { status: "waiting"; request_id: number; poll_after_ms?: number } } | AsyncRequestState;
  const first: Step = { data: { status: "waiting", request_id: requestId, poll_after_ms: pollAfterMs } };
  const poll = async (id: number): Promise<Step> => {
    const state = await fetchAsyncRequest(id);
    return state.status === "waiting"
      ? { data: { status: "waiting", request_id: id, poll_after_ms: state.poll_after_ms ?? pollAfterMs } }
      : state;
  };
  return (await awaitQueued<Step>(first, poll, maxWaitMs, opts)) as AsyncRequestState;
}
