/**
 * Estado de una revisión de precios y su sondeo: la siguiente consulta se programa al recibir la
 * anterior, se pausa con la pestaña oculta y se descartan respuestas de una revisión ya abandonada.
 */
import { computed, onBeforeUnmount, ref } from "vue";
import { pollGiveUp, type PollGiveUp } from "../services/priceCheck.logic";
import {
  priceCheckApi,
  type PriceCheckRun,
} from "../services/priceCheck.service";
import { apiErrorText } from "../services/apiErrorText";

export function usePriceCheck() {
  const enabled = ref(false);
  const run = ref<PriceCheckRun | null>(null);
  const starting = ref(false);
  const gaveUp = ref<PollGiveUp>(null);
  const error = ref("");

  let timer: ReturnType<typeof setTimeout> | null = null;
  let generation = 0;
  let startedAt = 0;
  let failures = 0;

  const running = computed(() => run.value?.status === "RUNNING");

  function stop(): void {
    if (timer) clearTimeout(timer);
    timer = null;
  }

  function reset(): void {
    generation++;
    stop();
    run.value = null;
    gaveUp.value = null;
    error.value = "";
  }

  function schedule(delay: number): void {
    stop();
    if (!running.value || gaveUp.value || document.hidden) return;
    timer = setTimeout(() => void poll(), delay);
  }

  async function poll(): Promise<void> {
    const mine = generation;
    const current = run.value;
    if (!current) return;
    try {
      const next = await priceCheckApi.progress(current.run_id);
      if (mine !== generation) return;
      failures = 0;
      run.value = next;
    } catch {
      if (mine !== generation) return;
      failures++;
    }
    gaveUp.value = running.value
      ? pollGiveUp(Date.now() - startedAt, failures)
      : null;
    schedule(run.value?.poll_after_ms ?? 2000);
  }

  function follow(next: PriceCheckRun | null): void {
    generation++;
    run.value = next;
    gaveUp.value = null;
    failures = 0;
    startedAt = Date.now();
    schedule(next?.poll_after_ms ?? 2000);
  }

  /**
   * Al entrar o cambiar de periodo: averigua si está activada y retoma la última revisión mensual
   * (`keepRun: false` en la factura individual, que siempre revisa lo suyo).
   */
  async function resume(
    dateFrom: string,
    dateTo: string,
    keepRun = true,
  ): Promise<void> {
    reset();
    const mine = generation;
    try {
      const state = await priceCheckApi.state(dateFrom, dateTo);
      if (mine !== generation) return;
      enabled.value = state.enabled;
      if (keepRun) follow(state.run);
    } catch {
      // Sin respuesta no se sabe si está activada: lo decide el servidor al emitir.
      if (mine === generation) enabled.value = false;
    }
  }

  async function start(body: Record<string, unknown>): Promise<void> {
    if (starting.value) return;
    reset();
    const mine = generation;
    starting.value = true;
    try {
      const created = await priceCheckApi.create(body);
      if (mine === generation) follow(created);
    } catch (e) {
      if (mine === generation)
        error.value = apiErrorText(e as { errorCode?: string });
    } finally {
      starting.value = false;
    }
  }

  /** «Consultar de nuevo», o releer tras decidir. */
  async function refresh(): Promise<void> {
    if (!run.value) return;
    stop();
    gaveUp.value = null;
    failures = 0;
    startedAt = Date.now();
    await poll();
  }

  function onVisibility(): void {
    if (document.hidden) stop();
    else if (running.value && !gaveUp.value) void poll();
  }
  document.addEventListener("visibilitychange", onVisibility);
  onBeforeUnmount(() => {
    generation++;
    stop();
    document.removeEventListener("visibilitychange", onVisibility);
  });

  return {
    enabled,
    run,
    starting,
    running,
    gaveUp,
    error,
    resume,
    start,
    refresh,
    reset,
  };
}

export type PriceCheck = ReturnType<typeof usePriceCheck>;
