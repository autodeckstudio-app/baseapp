import { describe, expect, it } from "vitest";
import { bookedTimePassed, noShowNeedsDecision, sameDayMoveDate } from "./arrival-policy.js";
import type { Booking } from "./types/booking.js";

// Monday 5 Oct 2026, booked for 11:30 in Ahmedabad. The studio closes at 9 pm.
const b = (o: Partial<Booking> = {}): Booking => ({ status: "CONFIRMED", scheduledAt: "2026-10-05T06:00:00.000Z", paymentStatus: "unpaid", ...o }) as Booking;
const at = (iso: string) => Date.parse(iso);
const before = at("2026-10-05T05:00:00Z"), late = at("2026-10-05T08:00:00Z"), closed = at("2026-10-05T16:00:00Z"), next = at("2026-10-06T06:00:00Z");

describe("bookedTimePassed: no online payment once the time has gone and the car is not here", () => {
  it("only after the booked time", () => {
    expect(bookedTimePassed(b(), "PENDING_VEHICLE", before)).toBe(false);
    expect(bookedTimePassed(b(), "PENDING_VEHICLE", late)).toBe(true);
    expect(bookedTimePassed(b(), undefined, late)).toBe(true);
  });
  it("never once the car is here or the visit is over", () => {
    expect(bookedTimePassed(b(), "VEHICLE_RECEIVED", late)).toBe(false);
    expect(bookedTimePassed(b({ standbyArrivedAt: "2026-10-05T07:00:00Z" } as Partial<Booking>), "PENDING_VEHICLE", late)).toBe(false);
    expect(bookedTimePassed(b({ status: "ACTIVE" as Booking["status"] }), undefined, late)).toBe(false);
  });
});

describe("sameDayMoveDate: later the same day until closing", () => {
  it("today, before and after the booked time", () => {
    expect(sameDayMoveDate(b(), "PENDING_VEHICLE", before)).toBe("2026-10-05");
    expect(sameDayMoveDate(b(), "PENDING_VEHICLE", late)).toBe("2026-10-05");
  });
  it("not after closing, not on another day, not once the car is here", () => {
    expect(sameDayMoveDate(b(), "PENDING_VEHICLE", closed)).toBeNull();
    expect(sameDayMoveDate(b(), "PENDING_VEHICLE", next)).toBeNull();
    expect(sameDayMoveDate(b(), "VEHICLE_RECEIVED", late)).toBeNull();
  });
});

describe("noShowNeedsDecision", () => {
  const missed = { status: "CANCELLED" as const, missedAt: "2026-10-05T15:30:00Z", advancePaidAt: "2026-10-04T06:00:00Z" };
  it("nothing to decide when they were told it is not refunded, or nothing was paid", () => {
    expect(noShowNeedsDecision(b({ ...missed, noShowRule: "all" }))).toBe(false);
    expect(noShowNeedsDecision(b({ ...missed, advancePaidAt: null } as Partial<Booking>))).toBe(false);
  });
  it("bookings paid under the earlier 20% promise still wait for the admin", () => {
    expect(noShowNeedsDecision(b(missed))).toBe(true);
  });
});
