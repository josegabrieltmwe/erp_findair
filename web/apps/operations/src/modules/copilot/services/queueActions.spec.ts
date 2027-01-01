import { describe, expect, it, vi } from "vitest";
import { copilotSelectRequest } from "@shared/platform/copilotDock";
import { resolveAction, runActions } from "./actions";

describe("copiloto sobre las colas de «Hoy»", () => {
  it("abre una cola y descarta cualquier otro parámetro", () => {
    expect(resolveAction({ type: "navigate", route: "home", query: { cola: "dacontr", x: "1" } })).toEqual({ name: "home", query: { cola: "dacontr" } });
    expect(resolveAction({ type: "navigate", route: "home", query: { cola: "<x>" } })).toBeNull();
  });

  it("desde el cockpit abre la cola en el cockpit, y en «Hoy» la que no existe allí", () => {
    const router = { push: vi.fn(), hasRoute: () => true, currentRoute: { value: { name: "cockpit" } } };
    const open = (cola: string) => runActions([{ type: "navigate", route: "home", query: { cola } }], router, { delayMs: 0 });
    expect(open("clwt")).toEqual({ name: "cockpit", query: { area: "cargo", cola: "clwt" } });
    expect(open("chat_clients")).toEqual({ name: "home", query: { cola: "chat_clients" } });
  });

  it("pide marcar solo ids válidos, sin navegar", () => {
    const router = { push: vi.fn(), hasRoute: () => true };
    runActions([{ type: "select", ids: [3, "4", -1, "a"] }], router);
    expect(copilotSelectRequest.value).toEqual([3, 4]);
    expect(router.push).not.toHaveBeenCalled();
  });
});
