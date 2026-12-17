import { describe, expect, it } from "vitest";
import { bookingNeed } from "./booking-needs";

describe("bookingNeed", () => {
  it("names a missed visit until it is decided", () => {
    expect(bookingNeed({ status: "CANCELLED", missedAt: "2026-12-17T10:00:00Z" })).toBe("Did not come. Keep or refund the advance");
    expect(bookingNeed({ status: "CANCELLED", missedAt: "2026-12-17T10:00:00Z", noShowResolution: "waive" })).toBeNull();
  });
  it("names a pending reschedule only", () => {
    expect(bookingNeed({ status: "CONFIRMED", rescheduleRequest: { status: "pending" } })).toBe("Asked for a new time");
    expect(bookingNeed({ status: "CONFIRMED", rescheduleRequest: { status: "approved" } })).toBeNull();
  });
  it("names an unpriced quote on an open booking", () => {
    expect(bookingNeed({ status: "REQUESTED", priceOnRequest: true })).toBe("Waiting for a price");
    expect(bookingNeed({ status: "REQUESTED", priceOnRequest: true, quoteStatus: "quoted" })).toBeNull();
    expect(bookingNeed({ status: "CANCELLED", priceOnRequest: true })).toBeNull();
  });
  it("leaves ordinary bookings alone", () => {
    expect(bookingNeed({ status: "CONFIRMED" })).toBeNull();
  });
});
