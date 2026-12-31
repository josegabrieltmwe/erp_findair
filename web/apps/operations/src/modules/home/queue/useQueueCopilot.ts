import { onBeforeUnmount, watch, type Ref } from "vue";
import { useRoute } from "vue-router";
import { copilotQueueRows, copilotSelectRequest, setCopilotSelection } from "@shared/platform/copilotDock";
import type { ListSource } from "@shared/listing/types";

/**
 * Une la cola con el copiloto: le cuenta qué filas hay marcadas y marca las que pida (solo las de la página
 * cargada). Marcar no ejecuta nada: la acción sigue siendo un botón de la cola.
 */
export function useQueueCopilot<TRow extends { id: number }>(source: ListSource<TRow>, selected: Ref<TRow[]>): void {
  const screen = String(useRoute().name ?? "");
  watch(selected, (rows) => setCopilotSelection(screen, rows.map((r) => r.id)));
  watch(
    () => source.rows,
    (rows) => (copilotQueueRows.value = rows.map((r) => Number(r.id)).slice(0, 50)),
    { immediate: true },
  );
  watch(
    [copilotSelectRequest, () => source.rows],
    ([ids, rows]) => {
      // Sin filas todavía (la cola se está abriendo): se atiende cuando lleguen.
      if (!ids || !(rows as TRow[]).length) return;
      copilotSelectRequest.value = null;
      selected.value = (rows as TRow[]).filter((r) => ids.includes(Number(r.id)));
    },
    { immediate: true },
  );
  onBeforeUnmount(() => {
    copilotSelectRequest.value = null;
    copilotQueueRows.value = [];
    setCopilotSelection(screen, []);
  });
}
