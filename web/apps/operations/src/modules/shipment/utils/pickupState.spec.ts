import { describe, expect, it } from "vitest";
import { pickupState } from "./pickupState";

describe("pickupState", () => {
  it("sin solicitar, esperando y fallida", () => {
    expect(pickupState("N", "")).toBe("none");
    expect(pickupState(null, null)).toBe("none");
    expect(pickupState("W", "")).toBe("requested");
    expect(pickupState("F", "")).toBe("failed");
  });

  it("confirmada por estado o por número", () => {
    for (const code of ["C", "E", "T"]) expect(pickupState(code, "")).toBe("confirmed");
    expect(pickupState("N", "PRG123")).toBe("confirmed");
    expect(pickupState("W", "PRG123")).toBe("confirmed");
  });
});
