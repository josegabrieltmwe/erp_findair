/**
 * Download buttons offered by the Copilot (`actions[]` of type "file").
 *
 * The backend only names a document from a closed list plus a numeric id: the URL is built HERE, through the BFF,
 * and the endpoint checks permissions and ownership again with the user's session. Nothing from the model is a URL.
 */
import type { CopilotAction, CopilotFile, CopilotFileDoc } from "../types";

const BASE = "/bff/v1";

const DOCS: Record<
  CopilotFileDoc,
  { idField: "shipment_id" | "invoice_id"; path: (id: number) => string }
> = {
  ldv_tmwe: {
    idField: "shipment_id",
    path: (id) => `api_label_tmwe_bundle?shipment_id=${id}&bundle=pdf`,
  },
  courier_label: {
    idField: "shipment_id",
    path: (id) => `api_label_combined_pdf?shipment_id=${id}`,
  },
  awb_mawb: {
    idField: "shipment_id",
    path: (id) => `api_awb_documents?cargo_id=${id}&type=mawb&format=pdf`,
  },
  awb_hawb: {
    idField: "shipment_id",
    path: (id) => `api_awb_documents?cargo_id=${id}&type=hawb&format=pdf`,
  },
  invoice_pdf: {
    idField: "invoice_id",
    path: (id) => `api_invoice_pdf?id=${id}&format=pdf&inline=1`,
  },
};

/** Valid file actions of a turn, without duplicates. Anything unknown or malformed is dropped. */
export function parseFiles(actions: readonly CopilotAction[]): CopilotFile[] {
  const out = new Map<string, CopilotFile>();
  for (const action of actions) {
    if (action.type !== "file" || typeof action.doc !== "string") continue;
    if (!Object.prototype.hasOwnProperty.call(DOCS, action.doc)) continue;
    const doc = action.doc as CopilotFileDoc;
    const id = action[DOCS[doc].idField];
    if (typeof id !== "number" || !Number.isSafeInteger(id) || id <= 0)
      continue;
    out.set(`${doc}:${id}`, {
      doc,
      id,
      url: `${BASE}/${DOCS[doc].path(id)}`,
    });
  }
  return [...out.values()];
}
