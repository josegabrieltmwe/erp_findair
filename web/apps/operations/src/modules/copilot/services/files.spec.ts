import { describe, expect, it } from "vitest";
import { parseFiles } from "./files";

describe("parseFiles", () => {
  it("builds BFF URLs for the allowed documents", () => {
    expect(
      parseFiles([
        { type: "file", doc: "ldv_tmwe", shipment_id: 55 },
        { type: "file", doc: "invoice_pdf", invoice_id: 7 },
      ]).map((f) => f.url),
    ).toEqual([
      "/bff/v1/api_label_tmwe_bundle?shipment_id=55&bundle=pdf",
      "/bff/v1/api_invoice_pdf?id=7&format=pdf&inline=1",
    ]);
  });

  it("drops unknown documents, bad ids, duplicates and other actions", () => {
    expect(
      parseFiles([
        { type: "file", doc: "../secret", shipment_id: 1 },
        { type: "file", doc: "toString", shipment_id: 1 },
        { type: "file", doc: "ldv_tmwe", shipment_id: "1&x=2" },
        { type: "file", doc: "invoice_pdf", shipment_id: 3 },
        { type: "navigate", route: "tracking" },
        { type: "file", doc: "awb_hawb", shipment_id: 5000001 },
        { type: "file", doc: "awb_hawb", shipment_id: 5000001 },
      ]),
    ).toHaveLength(1);
  });
});
