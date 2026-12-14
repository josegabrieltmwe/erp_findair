/**
 * Reintentos para las consultas de estado de una tarea asíncrona (chat y extracción). La tarea sigue en el
 * servidor aunque falle una consulta (corte de red, 429, reinicio en un despliegue): no se da por perdida al
 * primer fallo. Solo para lecturas; el POST que encarga la tarea no se repite.
 */
export const POLL_RETRY = { maxConsecutive: 6, baseMs: 1000, maxMs: 8000 };

/** Sin respuesta (red), tiempo agotado, demasiadas peticiones o error del servidor. */
export function isTransientError(e: unknown): boolean {
  const err = e as { name?: unknown; status?: unknown } | null | undefined;
  if (err?.name === "AbortError") return false;
  const status = typeof err?.status === "number" ? err.status : 0;
  return status === 0 || status === 408 || status === 429 || status >= 500;
}

export async function withPollRetry<T>(
  request: () => Promise<T>,
  signal?: AbortSignal,
): Promise<T> {
  for (let failures = 1; ; failures++) {
    try {
      return await request();
    } catch (e) {
      if (signal?.aborted || failures > POLL_RETRY.maxConsecutive || !isTransientError(e)) throw e;
      const wait = Math.min(POLL_RETRY.maxMs, POLL_RETRY.baseMs * 2 ** (failures - 1));
      await new Promise<void>((resolve) => setTimeout(resolve, wait));
    }
  }
}
