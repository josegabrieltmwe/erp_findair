import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { restoreConversation, saveConversation } from "./persistence";
import type { ChatBubble } from "../types";

const data = new Map<string, string>();
const storage = new Proxy(
  {},
  {
    ownKeys: () => [...data.keys()],
    getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }),
    get: (_t, name: string) =>
      ({
        getItem: (k: string) => data.get(k) ?? null,
        setItem: (k: string, v: string) => void data.set(k, v),
        removeItem: (k: string) => void data.delete(k),
      })[name],
  },
);
const as = (userKey: string, partnerId = 1) =>
  vi.stubGlobal("window", {
    sessionStorage: storage,
    __TMWE_OPERATIONS__: { userKey, partnerId },
  });
const bubbles: ChatBubble[] = [
  { id: 1, role: "user", text: "hola" },
  { id: 2, role: "assistant", text: "", pending: true },
];

describe("conversación guardada del copiloto", () => {
  beforeEach(() => data.clear());
  afterEach(() => vi.unstubAllGlobals());

  it("vuelve tras recargar, sin la respuesta a medias", () => {
    as("ana");
    saveConversation(bubbles, [], 3);
    expect(restoreConversation()?.bubbles.map((b) => b.id)).toEqual([1]);
  });

  it("no pasa a otro usuario ni a otro partner, y se borra", () => {
    as("ana");
    saveConversation(bubbles, [], 3);
    as("ana", 2);
    expect(restoreConversation()).toBeNull();
    expect(data.size).toBe(0);
  });
});
