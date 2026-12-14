import { ref } from "vue";

/** Arrastrar ficheros sobre una zona. El texto o los enlaces arrastrados se dejan al navegador. */
export function useFileDrop(onFiles: (files: File[]) => void) {
  const dragging = ref(false);
  // dragenter/dragleave saltan en cada hijo: se cuenta la profundidad para no parpadear.
  let depth = 0;

  const hasFiles = (e: DragEvent) =>
    Array.from(e.dataTransfer?.types ?? []).includes("Files");

  function onEnter(e: DragEvent): void {
    if (!hasFiles(e)) return;
    e.preventDefault();
    depth++;
    dragging.value = true;
  }

  function onOver(e: DragEvent): void {
    if (hasFiles(e)) e.preventDefault();
  }

  function onLeave(e: DragEvent): void {
    if (!hasFiles(e)) return;
    depth = Math.max(0, depth - 1);
    if (depth === 0) dragging.value = false;
  }

  function onDrop(e: DragEvent): void {
    if (!hasFiles(e)) return;
    // Sin esto el navegador abre el fichero y se pierde la conversación.
    e.preventDefault();
    depth = 0;
    dragging.value = false;
    const files = Array.from(e.dataTransfer?.files ?? []);
    if (files.length) onFiles(files);
  }

  return { dragging, onEnter, onOver, onLeave, onDrop };
}
