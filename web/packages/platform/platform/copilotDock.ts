/**
 * Estado compartido del copiloto flotante: lo usan la barra superior (botón), el panel montado en el shell
 * de la SPA y las páginas (filas seleccionadas como contexto y recarga tras una acción confirmada).
 */
import { onActivated, onDeactivated, ref, watch } from 'vue';

export type CopilotDockMode = 'closed' | 'panel' | 'expanded';

/** true solo donde hay un panel montado: sin él la barra no pinta el botón. */
export const copilotAvailable = ref(false);
export const copilotMode = ref<CopilotDockMode>('closed');
/** Propuestas pendientes de confirmar. */
export const copilotPending = ref(0);
/** Filas seleccionadas en la pantalla `route` (solo ids). */
export const copilotSelection = ref<{ route: string; ids: number[] }>({ route: '', ids: [] });
/** Filas que el copiloto pide marcar en la cola abierta; las consume esa cola. */
export const copilotSelectRequest = ref<number[] | null>(null);
/** Filas visibles en la cola abierta, en su orden (solo ids); las publica la cola que permite marcar. */
export const copilotQueueRows = ref<number[]>([]);
/** Sube cada vez que una acción confirmada cambia datos. */
export const copilotDataVersion = ref(0);

/** Diálogo que el copiloto pide abrir; lo consume la ficha de esa expedición. */
export interface CopilotDialogRequest {
  dialog: 'shipment_chat' | 'shipment_ldv' | 'shipment_proforma';
  id: number;
  draft?: string;
}
export const copilotDialog = ref<CopilotDialogRequest | null>(null);

/** La ficha `currentId` abre lo que le hayan pedido y lo da por atendido. */
export function useCopilotDialog(currentId: () => number | null | undefined, open: (request: CopilotDialogRequest) => void): void {
  watch(
    [copilotDialog, currentId],
    ([request, id]) => {
      if (!request || request.id !== Number(id)) return;
      copilotDialog.value = null;
      open(request);
    },
    { immediate: true },
  );
}

export function toggleCopilot(): void {
  copilotMode.value = copilotMode.value === 'closed' ? 'panel' : 'closed';
}

export function setCopilotSelection(route: string, ids: number[]): void {
  copilotSelection.value = { route, ids: ids.slice(0, 50) };
}

export function notifyCopilotDataChanged(): void {
  copilotDataVersion.value++;
}

/** Recarga la página cuando el copiloto ejecuta una acción; bajo KeepAlive solo la que está a la vista. */
export function useCopilotRefresh(reload: () => unknown): void {
  let active = true;
  onActivated(() => (active = true));
  onDeactivated(() => (active = false));
  watch(copilotDataVersion, () => {
    if (active) void reload();
  });
}
