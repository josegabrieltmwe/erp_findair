import { describe, expect, it, vi } from "vitest";
import { copilotSelectRequest } from "@shared/platform/copilotDock";
import { resolveAction, runActions } from "./actions";

describe("copiloto sobre las colas de «Hoy»", () => {
  it("abre una cola y descarta cualquier otro parámetro", () => {
    expect(resolveAction({ type: "navigate", route: "home", query: { cola: "dacontr", x: "1" } })).toEqual({ name: "home", query: { cola: "dacontr" } });
    expect(resolveAction({ type: "navigate", route: "home", query: { cola: "<x>" } })).toBeNull();
  });

  it("pide marcar solo ids válidos, sin navegar", () => {
    const router = { push: vi.fn(), hasRoute: () => true };
    runActions([{ type: "select", ids: [3, "4", -1, "a"] }], router);
    expect(copilotSelectRequest.value).toEqual([3, 4]);
    expect(router.push).not.toHaveBeenCalled();
  });
});
