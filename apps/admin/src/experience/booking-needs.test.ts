import { describe, expect, it } from "vitest";
import { bookingNeed, orderWord } from "./booking-needs";

describe("bookingNeed", () => {
  it("names a missed visit only when money was paid and its refund still needs a decision", () => {
    expect(bookingNeed({ status: "CANCELLED", missedAt: "2026-12-17T10:00:00Z", paymentStatus: "partial" })).toBe("Decide the refund");
    expect(bookingNeed({ status: "CANCELLED", missedAt: "2026-12-17T10:00:00Z", paymentStatus: "unpaid" })).toBeNull();
    expect(bookingNeed({ status: "CANCELLED", missedAt: "2026-12-17T10:00:00Z", paymentStatus: "partial", noShowResolution: "waive" })).toBeNull();
  });
  it("a cancelled paid booking waits until its refund has a yes", () => {
    expect(bookingNeed({ status: "CANCELLED", paymentStatus: "paid", refundStatus: "awaiting_approval" })).toBe("Approve the refund");
    expect(bookingNeed({ status: "CANCELLED", paymentStatus: "paid", refundStatus: "approved" })).toBeNull();
  });
  it("names a pending reschedule only", () => {
    expect(bookingNeed({ status: "CONFIRMED", rescheduleRequest: { status: "pending" } })).toBe("Asked for a new time");
    expect(bookingNeed({ status: "CONFIRMED", rescheduleRequest: { status: "approved" } })).toBeNull();
  });
  it("names an unpriced quote on an open booking", () => {
    expect(bookingNeed({ status: "REQUESTED", priceOnRequest: true })).toBe("Set a price");
    expect(bookingNeed({ status: "REQUESTED", priceOnRequest: true, quoteStatus: "quoted" })).toBeNull();
    // The car is here for a free check: Quotes already lists it, so it is not asked for twice.
    expect(bookingNeed({ status: "CONFIRMED", priceOnRequest: true, inspectionQuoteId: "q" })).toBeNull();
    expect(bookingNeed({ status: "CANCELLED", priceOnRequest: true })).toBeNull();
  });
  it("leaves ordinary bookings alone", () => {
    expect(bookingNeed({ status: "CONFIRMED" })).toBeNull();
  });
  it("an order or a free check without a time is named in words, never with a time", () => {
    const check = { status: "CONFIRMED", checkOf: "j", waitingSince: "2026-12-26T10:00:00Z" };
    expect(orderWord(check)).toBe("Pick a time");
    expect(orderWord({ ...check, missCount: 1 })).toBeNull();
    const order = { waitingSince: check.waitingSince, order: { step: "ordered", items: [] } as never };
    expect(orderWord({ ...order, status: "CONFIRMED" })).toBe("On order");
    expect(orderWord({ ...order, status: "PENDING" })).toBe("Half not paid");
    expect(orderWord({ status: "CONFIRMED" })).toBeNull();
  });
});
