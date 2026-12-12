import { describe, expect, it } from "vitest";
import { translateQuoteIssue } from "./quoteValidation";

describe("translateQuoteIssue", () => {
  it("traduce MANUAL_TERMINAL (NOTRM / PREPAG) con el terminal como parámetro", () => {
    const calls: Array<[string, Record<string, string | number>]> = [];
    const text = translateQuoteIssue(
      {
        code: "MANUAL_TERMINAL",
        severity: "error",
        message: "fallback",
        detail: { terminal: "NOTRM", field: "terminal_part" },
      } as never,
      (key, params) => {
        calls.push([key, params]);
        return key;
      },
    );
    expect(text).toBe("cargo.quote_validation.MANUAL_TERMINAL");
    expect(calls[0][1]).toEqual({ terminal: "NOTRM", field: "terminal_part" });
  });

  it("un código desconocido cae al mensaje del API", () => {
    expect(
      translateQuoteIssue(
        { code: "X", severity: "error", message: "m" } as never,
        (k) => k,
      ),
    ).toBe("m");
  });
});
