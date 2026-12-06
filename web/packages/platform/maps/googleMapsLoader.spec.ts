// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  loadGoogleMaps,
  resetGoogleMapsLoaderForTests,
} from "./googleMapsLoader";

afterEach(() => {
  resetGoogleMapsLoaderForTests();
  delete (window as unknown as Record<string, unknown>).google;
  document.head.innerHTML = "";
});

describe("cargador de Google Maps", () => {
  it("reutiliza google.maps si ya está cargado", async () => {
    const maps = { importLibrary: async () => ({}) };
    (window as unknown as Record<string, unknown>).google = { maps };
    expect(await loadGoogleMaps("")).toBe(maps);
  });

  it("sin clave ni Google cargado rechaza sin tocar el DOM", async () => {
    const append = vi.spyOn(document.head, "append");
    await expect(loadGoogleMaps("")).rejects.toThrow(/key/i);
    expect(append).not.toHaveBeenCalled();
    append.mockRestore();
  });

  it("inyecta un único script con la clave y resuelve con el callback", async () => {
    // happy-dom no carga scripts remotos: se intercepta el append.
    const appended: HTMLScriptElement[] = [];
    const append = vi
      .spyOn(document.head, "append")
      .mockImplementation((...nodes) => {
        appended.push(...(nodes as HTMLScriptElement[]));
      });
    const a = loadGoogleMaps("K1");
    const b = loadGoogleMaps("K1");
    expect(appended).toHaveLength(1);
    const url = new URL(appended[0].src);
    expect(url.searchParams.get("key")).toBe("K1");
    expect(url.searchParams.get("loading")).toBe("async");
    const maps = { importLibrary: async () => ({}) };
    (window as unknown as Record<string, unknown>).google = { maps };
    (window as unknown as Record<string, () => void>)[
      url.searchParams.get("callback")!
    ]();
    expect(await a).toBe(maps);
    expect(await b).toBe(maps);
    append.mockRestore();
  });
});
