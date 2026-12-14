import { describe, expect, it, vi } from "vitest";
import { useFileDrop } from "./useFileDrop";

function dragEvent(types: string[], files: File[] = []) {
  return {
    dataTransfer: { types, files },
    preventDefault: vi.fn(),
  } as unknown as DragEvent;
}

describe("useFileDrop", () => {
  it("entrega los ficheros soltados y evita que el navegador los abra", () => {
    const onFiles = vi.fn();
    const drop = useFileDrop(onFiles);
    const file = new File(["x"], "awb.pdf", { type: "application/pdf" });
    const event = dragEvent(["Files"], [file]);

    drop.onEnter(dragEvent(["Files"]));
    expect(drop.dragging.value).toBe(true);
    drop.onDrop(event);

    expect(event.preventDefault).toHaveBeenCalled();
    expect(onFiles).toHaveBeenCalledWith([file]);
    expect(drop.dragging.value).toBe(false);
  });

  it("ignora el texto arrastrado", () => {
    const onFiles = vi.fn();
    const drop = useFileDrop(onFiles);
    const event = dragEvent(["text/plain"]);

    drop.onEnter(event);
    drop.onDrop(event);

    expect(drop.dragging.value).toBe(false);
    expect(event.preventDefault).not.toHaveBeenCalled();
    expect(onFiles).not.toHaveBeenCalled();
  });

  it("sigue marcado al pasar entre elementos hijos", () => {
    const drop = useFileDrop(vi.fn());
    drop.onEnter(dragEvent(["Files"]));
    drop.onEnter(dragEvent(["Files"]));
    drop.onLeave(dragEvent(["Files"]));
    expect(drop.dragging.value).toBe(true);
    drop.onLeave(dragEvent(["Files"]));
    expect(drop.dragging.value).toBe(false);
  });
});
