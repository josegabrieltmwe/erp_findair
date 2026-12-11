import { ref, watch } from "vue";
import type { TerminalAddressMissing } from "@cargo/services/linked_express.service";

export type TerminalAddressChoice = "resolved" | "skip" | "cancel";

/**
 * Estado del diálogo TerminalAddressDialog como promesa: `await ask(info)` devuelve qué decidió la persona
 * (dirección guardada, seguir sin ella, o cancelar/cerrar).
 */
export function useTerminalAddressPrompt() {
  const show = ref(false);
  const info = ref<TerminalAddressMissing | null>(null);
  let settle: ((c: TerminalAddressChoice) => void) | null = null;

  function finish(c: TerminalAddressChoice): void {
    const s = settle;
    settle = null;
    show.value = false;
    s?.(c);
  }

  // Cerrar con la X / Esc sin elegir = cancelar.
  watch(show, (open) => {
    if (!open) finish("cancel");
  });

  function ask(i: TerminalAddressMissing): Promise<TerminalAddressChoice> {
    info.value = i;
    return new Promise((resolve) => {
      settle = resolve;
      show.value = true;
    });
  }

  return {
    show,
    info,
    ask,
    onResolved: () => finish("resolved"),
    onSkip: () => finish("skip"),
  };
}
