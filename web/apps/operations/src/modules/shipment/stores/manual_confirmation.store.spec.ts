import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";

const get = vi.fn();
const resolve = vi.fn();
const savePieceRefs = vi.fn();

vi.mock("@shipment/services/manual_confirmation.service", () => ({
  manualConfirmationService: {
    get: (...a: unknown[]) => get(...a),
    resolve: (...a: unknown[]) => resolve(...a),
    savePieceRefs: (...a: unknown[]) => savePieceRefs(...a),
  },
}));

import { useManualConfirmationStore } from "./manual_confirmation.store";

const OFFER = {
  mode: "air",
  transit_days: 6,
  valid_to: "2027-01-31",
  owners: ["Agora Freight"],
};
const PIECES = [
  {
    n_collo: 1,
    collo_id: 11,
    segnacollo: "0000000011",
    ref: "",
    code: "0000000011",
    source: "tmwe",
  },
];

function pendingData() {
  return {
    shipment_id: 7,
    confirmation: { status: "pending" },
    can_resolve: true,
    can_change_awb: false,
    refund: null,
    pieces: PIECES,
    offer: OFFER,
  };
}

describe("manual_confirmation.store", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    get.mockReset();
    resolve.mockReset();
    savePieceRefs.mockReset();
  });

  it("loads state, offer and pieces with a single request", async () => {
    get.mockResolvedValue({ success: true, data: pendingData() });
    const s = useManualConfirmationStore();

    await s.load(7);

    expect(get).toHaveBeenCalledTimes(1);
    expect(s.applicable).toBe(true);
    expect(s.confirmation?.status).toBe("pending");
    expect(s.canResolve).toBe(true);
    expect(s.offer?.mode).toBe("air");
    expect(s.pieces).toHaveLength(1);
  });

  it("is not applicable for a shipment without manual confirmation data", async () => {
    get.mockResolvedValue({
      success: true,
      data: {
        shipment_id: 8,
        confirmation: null,
        can_resolve: false,
        pieces: null,
        offer: null,
      },
    });
    const s = useManualConfirmationStore();

    await s.load(8);

    expect(s.applicable).toBe(false);
  });

  it("ignores a late response of another shipment", async () => {
    let release: (v: unknown) => void = () => {};
    get.mockReturnValueOnce(new Promise((r) => (release = r)));
    get.mockResolvedValueOnce({
      success: true,
      data: { ...pendingData(), confirmation: { status: "confirmed" } },
    });
    const s = useManualConfirmationStore();

    const first = s.load(1);
    await s.load(2);
    release({ success: true, data: pendingData() });
    await first;

    expect(s.shipmentId).toBe(2);
    expect(s.confirmation?.status).toBe("confirmed");
  });

  it("keeps the offer when a decision response does not carry it", async () => {
    get.mockResolvedValue({ success: true, data: pendingData() });
    resolve.mockResolvedValue({
      success: true,
      data: {
        shipment_id: 7,
        confirmation: { status: "confirmed", reference: "123" },
        can_resolve: false,
        can_change_awb: true,
        pieces: PIECES,
      },
    });
    const s = useManualConfirmationStore();
    await s.load(7);

    const ok = await s.resolve("confirmed", {
      awb: "123",
      client_message: "",
      note: "",
    });

    expect(ok).toBe(true);
    expect(s.confirmation?.status).toBe("confirmed");
    expect(s.offer?.mode).toBe("air");
    expect(s.saving).toBeNull();
  });

  it("maps API error codes to message keys", async () => {
    get.mockResolvedValue({ success: true, data: pendingData() });
    resolve.mockRejectedValue({ errorCode: "AWB_INVALID" });
    const s = useManualConfirmationStore();
    await s.load(7);

    const ok = await s.resolve("confirmed", {
      awb: "x",
      client_message: "",
      note: "",
    });

    expect(ok).toBe(false);
    expect(s.errorKey).toBe("error_awb");
    expect(s.saving).toBeNull();
  });

  it("saves piece references and replaces the list, or maps the error", async () => {
    get.mockResolvedValue({ success: true, data: pendingData() });
    const s = useManualConfirmationStore();
    await s.load(7);

    savePieceRefs.mockResolvedValueOnce({
      success: true,
      data: {
        shipment_id: 7,
        pieces: [
          { ...PIECES[0], ref: "AGR-1", code: "AGR-1", source: "agora" },
        ],
      },
    });
    expect(await s.savePieceRefs({ 1: "AGR-1" })).toBe(true);
    expect(s.pieces[0].ref).toBe("AGR-1");

    savePieceRefs.mockRejectedValueOnce({ errorCode: "REF_DUPLICATED" });
    expect(await s.savePieceRefs({ 1: "AGR-1" })).toBe(false);
    expect(s.pieceErrorKey).toBe("error_duplicated");
  });
});
