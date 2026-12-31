import { onBeforeUnmount, onMounted } from "vue";

/** Lo que el atajo necesita del paginador de registros (cargo y courier lo cumplen). */
interface ShortcutNavigator {
  hasPrev: { value: boolean };
  hasNext: { value: boolean };
  total: { value: number };
  records: { value: Array<{ id: number | string }> };
  goPrev: () => void;
  goNext: () => void;
  goTo: (id: number | string) => void;
}

/**
 * Atajos de teclado de la ficha en página completa (los de siempre): ←/k anterior, →/j siguiente, `g g` primero,
 * `G` último y Esc vuelve al listado. Solo actúan si hay grupo que recorrer, no con el foco en un campo, no con
 * modificadores, y Esc no hace nada mientras haya una ventana, menú o cajón abierto encima.
 */
export function useRecordShortcuts(
  navigator: ShortcutNavigator,
  backToList: () => void,
): void {
  let chord = false;
  let chordTimer: number | null = null;
  const clearChord = (): void => {
    chord = false;
    if (chordTimer !== null) window.clearTimeout(chordTimer);
    chordTimer = null;
  };
  const overlayOpen = (): boolean =>
    document.querySelector(".v-overlay--active") !== null;

  function onKey(e: KeyboardEvent): void {
    const t = e.target;
    if (
      t instanceof HTMLElement &&
      (t.matches("input,textarea,select") || t.isContentEditable)
    )
      return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === "Escape") {
      if (overlayOpen()) return;
      e.preventDefault();
      backToList();
      return;
    }
    if (navigator.total.value === 0 || overlayOpen()) return;

    if (chord) {
      clearChord();
      if (e.key === "g") {
        e.preventDefault();
        const first = navigator.records.value[0];
        if (first) navigator.goTo(first.id);
      }
      return;
    }
    switch (e.key) {
      case "ArrowLeft":
      case "k":
        if (navigator.hasPrev.value) {
          e.preventDefault();
          navigator.goPrev();
        }
        return;
      case "ArrowRight":
      case "j":
        if (navigator.hasNext.value) {
          e.preventDefault();
          navigator.goNext();
        }
        return;
      case "g":
        chord = true;
        chordTimer = window.setTimeout(clearChord, 800);
        return;
      case "G": {
        e.preventDefault();
        const arr = navigator.records.value;
        const last = arr[arr.length - 1];
        if (last) navigator.goTo(last.id);
        return;
      }
    }
  }

  onMounted(() => document.addEventListener("keydown", onKey));
  onBeforeUnmount(() => {
    document.removeEventListener("keydown", onKey);
    clearChord();
  });
}
