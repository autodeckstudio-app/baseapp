import { describe, it, expect, vi } from "vitest";
vi.mock("../lib/studio-service", () => ({ listenToBookingsByDate: vi.fn() }));
import { quoteStatusByBooking } from "./useQuoteStatusByBooking";
import { visitTiming } from "@autodeck/core";

describe("Studio Today and quotes (QA-10)", () => {
  const map = quoteStatusByBooking([{ id: "b1", quoteStatus: "quoted" }, { id: "b2", quoteStatus: "approved" }, { id: "b3" } as never]);
  // Checked in 3 minutes ago, 0 minute catalogue duration: the planned end has already passed.
  const job = (bookingId: string) => ({ id: "j" + bookingId, bookingId, status: "VEHICLE_RECEIVED" as const, scheduledAt: "2026-12-10T09:00:00.000Z", estimatedEndAt: "2026-12-10T09:00:00.000Z" });
  const now = Date.parse("2026-12-10T09:03:00.000Z");
  it("maps each booking to its quote state", () => expect(map).toEqual({ b1: "quoted", b2: "approved" }));
  it("a job waiting for quote approval is not late and reads Quote pending", () => {
    const t = visitTiming({ ...job("b1"), quoteStatus: map["b1"] }, now);
    expect(t.phase).toBe("quote_pending");
    expect(t.label).toBe("Quote pending");
    expect(t.needsAttention).toBe(false);
  });
  it("an approved quote or a job with no quote is timed as before", () => {
    const planned = { scheduledAt: "2026-12-10T08:00:00.000Z" };
    expect(visitTiming({ ...job("b2"), ...planned, quoteStatus: map["b2"] }, now).phase).toBe("overrun");
    expect(visitTiming({ ...job("b3"), ...planned, quoteStatus: map["b3"] }, now).phase).toBe("overrun");
    // No length planned: nothing to be late against.
    expect(visitTiming({ ...job("b2"), quoteStatus: map["b2"] }, now).phase).toBe("unknown");
  });
});
