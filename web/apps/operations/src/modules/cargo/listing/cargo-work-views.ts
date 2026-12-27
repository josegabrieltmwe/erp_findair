import type { ListingWorkView } from "@shared/listing/types";

export const CARGO_WORK_VIEWS = [
  {
    id: "standard",
    labelKey: "listing.work_view.standard",
    columns: [
      "id",
      "cliente",
      "recipient",
      "origin",
      "destination",
      "awb",
      "created",
      "flight",
      "packages",
      "weight",
      "price",
      "offer",
      "status",
      "actions",
    ],
    bulkActions: ["control", "archive", "delete"],
  },
  {
    id: "tracking",
    labelKey: "listing.work_view.tracking",
    columns: [
      "id",
      "awb",
      "origin",
      "destination",
      "flight",
      "cliente",
      "status",
      "actions",
    ],
    bulkActions: ["control", "archive", "delete"],
  },
  {
    id: "control",
    labelKey: "listing.work_view.control",
    columns: [
      "id",
      "cliente",
      "origin",
      "destination",
      "packages",
      "weight",
      "status",
      "actions",
    ],
    bulkActions: ["control", "archive", "delete"],
    suggestedBulkAction: "control",
  },
] as const satisfies readonly ListingWorkView[];

export function cargoDefaultWorkView(listingType: string): string {
  if (listingType === "in_transit") return "tracking";
  return "standard";
}
