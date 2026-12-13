import { beforeEach, describe, expect, it, vi } from "vitest";

const http = vi.fn();
vi.mock("./http", () => ({ http: (...a: unknown[]) => http(...a) }));

import { pickupService } from "./pickup.service";

/**
 * «Anular recogida» llamaba con GET. El API (Cancel_Pickup_Controller) y el
 * BFF solo aceptan POST, asi que el boton devolvia 405 y nunca anulaba.
 */
describe("recogida del courier: solo POST", () => {
  beforeEach(() => {
    http.mockReset();
    http.mockResolvedValue({ success: true });
  });

  it("cancel usa POST con el body", async () => {
    await pickupService.cancel(1001);
    const [url, opts] = http.mock.calls[0];
    expect(url).toBe("/cancel_pickup");
    expect(opts.method).toBe("POST");
    expect(opts.body).toEqual({ shipment_id: 1001 });
    expect(opts.query).toBeUndefined();
  });

  it("reserve sigue usando POST con confirm", async () => {
    await pickupService.reserve(1001, true);
    const [url, opts] = http.mock.calls[0];
    expect(url).toBe("/reserve_pickup");
    expect(opts.method).toBe("POST");
    expect(opts.body).toEqual({ shipment_id: 1001, confirm: true });
  });
});
