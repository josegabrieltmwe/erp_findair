/** Lógica pura de la revisión de precios (sin Vue ni red): cuándo sondear y quién se puede emitir. */
import type { CustomerCheck, PriceCheckRun } from "./priceCheck.service";

export const POLL_MAX_WAIT_MS = 15 * 60 * 1000;
export const POLL_MAX_CONSECUTIVE_ERRORS = 5;

export type PollGiveUp = "timeout" | "errors" | null;

/** Un error aislado es transitorio; pasado el tiempo máximo se sigue calculando en el servidor. */
export function pollGiveUp(
  elapsedMs: number,
  consecutiveErrors: number,
): PollGiveUp {
  if (consecutiveErrors >= POLL_MAX_CONSECUTIVE_ERRORS) return "errors";
  if (elapsedMs > POLL_MAX_WAIT_MS) return "timeout";
  return null;
}

export type CustomerState =
  | "running"
  | "stale"
  | "undecided"
  | "ok"
  | "missing";

/** Estado de un cliente: el mismo criterio con el que el servidor deja o no emitir. */
export function customerState(
  run: PriceCheckRun | null,
  customerId: number,
): CustomerState {
  const c: CustomerCheck | undefined = run?.customers.find(
    (x) => x.customer_id === customerId,
  );
  if (!c) return "missing";
  if (c.pending > 0) return "running";
  if (c.stale > 0) return "stale";
  if (c.undecided > 0) return "undecided";
  return "ok";
}

/** ¿Vale la revisión para emitir a todos los clientes marcados? */
export function canEmitWith(
  run: PriceCheckRun | null,
  customerIds: number[],
): boolean {
  if (!run || (run.status !== "RUNNING" && run.status !== "READY"))
    return false;
  return customerIds.every((id) => customerState(run, id) === "ok");
}

export function undecidedTotal(run: PriceCheckRun | null): number {
  return (run?.customers ?? []).reduce((s, c) => s + c.undecided, 0);
}

export function percent(run: PriceCheckRun | null): number {
  if (!run || run.total <= 0) return 0;
  return Math.floor((run.done / run.total) * 100);
}
