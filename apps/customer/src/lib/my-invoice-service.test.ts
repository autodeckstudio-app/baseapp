import { describe, it, expect, vi } from "vitest";
vi.mock("./firebase", () => ({ functions: {} }));
import { findMyInvoice, getMyVisitInvoice } from "./my-invoice-service";

describe("findMyInvoice", () => {
  it("asks the server with the tidy number and returns what it found", async () => {
    const call = vi.fn().mockResolvedValue({ data: { kind: "visit", invoiceId: "vi_vr_" + "a".repeat(64) } });
    await expect(findMyInvoice(" inv-2026-00025 ", call as never)).resolves.toEqual({ kind: "visit", invoiceId: "vi_vr_" + "a".repeat(64) });
    expect(call).toHaveBeenCalledWith({ invoiceNumber: "INV-2026-00025" });
  });
  it("treats not found as no invoice, and never calls the server for something that is not an invoice number", async () => {
    const call = vi.fn().mockRejectedValue({ code: "functions/not-found" });
    await expect(findMyInvoice("INV-2026-00025", call as never)).resolves.toBeNull();
    const never = vi.fn();
    await expect(findMyInvoice("../admin", never as never)).resolves.toBeNull();
    expect(never).not.toHaveBeenCalled();
  });
  it("passes other failures on, so the screen can fall back", async () => {
    await expect(findMyInvoice("INV-2026-00025", vi.fn().mockRejectedValue({ code: "functions/unavailable" }) as never)).rejects.toMatchObject({ code: "functions/unavailable" });
    await expect(findMyInvoice("INV-2026-00025", vi.fn().mockResolvedValue({ data: { kind: "other", invoiceId: "x" } }) as never)).rejects.toThrow();
  });
});

describe("getMyVisitInvoice", () => {
  it("never calls the server with an id that is not a visit invoice id", async () => {
    const call = vi.fn();
    await expect(getMyVisitInvoice("../x", call as never)).rejects.toThrow();
    expect(call).not.toHaveBeenCalled();
  });
});
