import { describe, expect, it } from "vitest";
import {
  firstEmail,
  mailtoUrl,
  normalizePhone,
  telUrl,
  whatsappUrl,
} from "./contactLinks";

describe("contactLinks", () => {
  it("normaliza teléfonos con prefijo internacional", () => {
    expect(normalizePhone("+39 02 1234 5678")).toBe("+390212345678");
    expect(normalizePhone("0039 02 12345678")).toBe("+390212345678");
  });

  it("descarta valores que no son teléfono", () => {
    expect(normalizePhone("")).toBe("");
    expect(normalizePhone(null)).toBe("");
    expect(normalizePhone("12-3")).toBe("");
  });

  it("WhatsApp solo con prefijo internacional", () => {
    expect(whatsappUrl("+39 333 1234567")).toBe("https://wa.me/393331234567");
    expect(whatsappUrl("333 1234567")).toBe("");
  });

  it("tel acepta números nacionales", () => {
    expect(telUrl("333 1234567")).toBe("tel:3331234567");
    expect(telUrl("")).toBe("");
  });

  it("toma el primer e-mail válido de una lista", () => {
    expect(firstEmail("no-es-mail; a@b.it, c@d.com")).toBe("a@b.it");
    expect(mailtoUrl("x")).toBe("");
    expect(mailtoUrl("a@b.it")).toBe("mailto:a@b.it");
  });
});
