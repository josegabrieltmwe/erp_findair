import { describe, expect, it } from "vitest";
import { summarizeExtraction } from "./attachmentSummary";

describe("summarizeExtraction", () => {
  it("vuelca los campos extraídos como una lista plana con su ruta", () => {
    const text = summarizeExtraction("factura.pdf", {
      extracted: {
        destination: { city: "Milano", postal_code: "20100" },
        parcels: { count: 3 },
      },
      warnings: [],
      missingFields: [],
    });
    expect(text).toContain("factura.pdf");
    expect(text).toContain("- destination.city: Milano");
    expect(text).toContain("- destination.postal_code: 20100");
    expect(text).toContain("- parcels.count: 3");
  });

  it("añade los campos sin leer y los avisos al final", () => {
    const text = summarizeExtraction("x.png", {
      extracted: { weight: 10 },
      warnings: ["peso aproximado"],
      missingFields: ["destination.address"],
    });
    expect(text).toContain(
      "Campos que no se pudieron leer: destination.address.",
    );
    expect(text).toContain("Avisos de la extracción: peso aproximado.");
  });

  it("conserva los bultos, que llegan como lista de objetos", () => {
    const text = summarizeExtraction("packing.pdf", {
      extracted: {
        parcel_info: {
          dimensions: [
            { count: 2, weight: 10 },
            { count: 1, weight: 5 },
          ],
        },
      },
      warnings: [],
      missingFields: [],
    });
    expect(text).toContain("- parcel_info.dimensions[1].count: 2");
    expect(text).toContain("- parcel_info.dimensions[2].weight: 5");
  });

  it("no supera el tope de caracteres y lo dice", () => {
    const text = summarizeExtraction(
      "largo.pdf",
      {
        extracted: {
          lines: Array.from({ length: 400 }, (_, i) => ({ n: i })),
        },
        warnings: ["x".repeat(500)],
        missingFields: [],
      },
      { maxChars: 1000 },
    );
    expect(text.length).toBeLessThanOrEqual(1000);
    expect(text).toContain("Hay más datos que no caben");
  });

  it("con una petición del usuario no pide preparar la expedición", () => {
    const text = summarizeExtraction(
      "f.pdf",
      { extracted: { a: 1 }, warnings: [], missingFields: [] },
      { hasRequest: true },
    );
    expect(text).not.toContain("prepárame la expedición");
  });

  it("omite valores vacíos", () => {
    const text = summarizeExtraction("x.png", {
      extracted: { note: "", city: "Roma" },
      warnings: [],
      missingFields: [],
    });
    expect(text).not.toContain("- note:");
    expect(text).toContain("- city: Roma");
  });

  it("con varios ficheros lo dice y avisa si no se usaron todos", () => {
    const text = summarizeExtraction(["factura.pdf", "pl.pdf", "awb.pdf"], {
      extracted: { a: 1 },
      warnings: [],
      missingFields: [],
      filesUsed: 2,
      filesTotal: 3,
    });
    expect(text).toContain(
      "3 documentos de una misma expedición (factura.pdf, pl.pdf, awb.pdf)",
    );
    expect(text).toContain("Solo se han podido usar 2 de los 3 documentos.");
  });
});
