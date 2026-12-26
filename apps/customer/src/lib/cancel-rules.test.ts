import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";
import { cancelState } from "./booking-rules";
import { BOOKING_RULES, type Booking } from "@autodeck/core";

const H = 3_600_000;
const now = Date.parse("2026-10-20T06:00:00Z");
const b = (hoursAhead: number, status = "CONFIRMED", total = 100_000) => ({ status, scheduledAt: new Date(now + hoursAhead * H).toISOString(), totalAmount: total, estimatedEndAt: new Date(now + (hoursAhead + 1) * H).toISOString(), scheduledDate: "2026-10-22", scheduledTime: "10:00" }) as unknown as Booking;

describe("customer cancel rules", () => {
  const paid = (hoursAhead: number, o: Record<string, unknown> = {}) => ({ ...b(hoursAhead), paymentStatus: "paid", bookingRules: BOOKING_RULES, ...o }) as unknown as Booking;
  it("washing and detailing are free until 4 hours before, then 20% of the work", () => {
    expect(cancelState(paid(30), now, "washing")).toMatchObject({ canCancel: true, feePaise: 0, refundPaise: 100_000 });
    expect(cancelState(paid(2), now, "washing")).toMatchObject({ canCancel: true, feePaise: 20_000, refundPaise: 80_000 });
  });
  it("bigger work is free until 24 hours before, then 10%, never more than ₹5,000", () => {
    expect(cancelState(paid(30), now, "ceramic").feePaise).toBe(0);
    expect(cancelState(paid(20), now, "ceramic")).toMatchObject({ canCancel: true, feePaise: 10_000 });
    expect(cancelState(paid(20, { totalAmount: 11_500_000 }), now, "ppf")).toMatchObject({ feePaise: 500_000, refundPaise: 11_000_000 });
  });
  it("a booking made before the rules never pays more than it was promised", () => {
    expect(cancelState(paid(2, { totalAmount: 210_000, bookingRules: undefined }), now, "washing").feePaise).toBe(10_000);
  });
  it("nothing paid, nothing charged; an advance never charges more than itself", () => {
    expect(cancelState(b(2), now, "washing")).toMatchObject({ canCancel: true, feePaise: 0, refundPaise: 0 });
    expect(cancelState(paid(2, { paymentStatus: "partial", combinedPayment: { payNowPaise: 15_000 } }), now, "washing")).toMatchObject({ feePaise: 15_000, refundPaise: 0 });
  });
  it("part of it was paid and this screen does not know how much: the charge is shown, no invented refund", () => {
    expect(cancelState(paid(2, { paymentStatus: "partial" }), now, "washing")).toMatchObject({ feePaise: 20_000, refundPaise: null });
  });
  it("once the car is at the studio there is no online cancel", () => {
    expect(cancelState(b(1, "ACTIVE"), now, "washing")).toMatchObject({ canCancel: false, lateToCancel: true });
  });
  it("no day-before block or line is left anywhere in the app", () => {
    for (const f of ["./booking-rules.ts", "../app/(tabs)/bookings/[id].tsx"]) { const t = readFileSync(new URL(f, import.meta.url).pathname, "utf8"); expect(t).not.toContain("until the day before"); expect(t).not.toContain("SAME_DAY"); }
  });
});

describe("Round 5 booking page", () => {
  const d = readFileSync(new URL("../app/(tabs)/bookings/[id].tsx", import.meta.url).pathname, "utf8");
  it("shows Pending payment with a Pay now retry, an Expired notice, the refund line and a specific error title", () => {
    expect(d).toContain("Pending payment"); expect(d).toContain('label="Pay now"'); expect(d).toContain("Slot released");
    expect(d).toContain("Refund recorded"); expect(d).toContain("<CancelBooking "); expect(d).not.toContain('title="Something went wrong"');
  });
});

import { expectedReady, readyRowTitle } from "./booking-rules";
import { DEV_SAMPLE_BOOKING } from "./booking-dev-sample";
describe("expected ready never precedes the start", () => {
  const base = { scheduledAt: "2026-10-23T04:30:00.000Z", estimatedEndAt: "2026-10-23T06:00:00.000Z" } as const;
  it("uses the studio end date and time when it is after the start (IST)", () => {
    expect(expectedReady({ ...base, estimatedEndDate: "2026-10-23", estimatedEndTime: "11:30" })).toEqual({ date: "2026-10-23", time: "11:30" });
  });
  it("a stored end before the start falls back to estimatedEndAt, or hides when that is wrong too", () => {
    expect(expectedReady({ ...base, estimatedEndDate: "2026-10-22", estimatedEndTime: "11:30" })).toEqual({ date: "2026-10-23", time: "11:30" });
    expect(expectedReady({ scheduledAt: base.scheduledAt, estimatedEndAt: "2026-10-23T01:00:00.000Z", estimatedEndDate: "2026-10-22", estimatedEndTime: "11:30" })).toBeNull();
    // No time planned yet (a repair priced after a look): the end equals the start.
    expect(expectedReady({ scheduledAt: base.scheduledAt, estimatedEndAt: base.scheduledAt, estimatedEndDate: "2026-10-22", estimatedEndTime: "11:30" })).toBeNull();
  });
  it("the dev sample booking is internally consistent", () => {
    const r = expectedReady(DEV_SAMPLE_BOOKING);
    expect(r).not.toBeNull();
    expect(`${r!.date}T${r!.time}`).toBe(`${DEV_SAMPLE_BOOKING.scheduledDate}T11:30`);
  });
});

describe("booking status stays on the themed visit surface", () => {
  it("current status remains without a misleading Live badge", () => {
    const src = readFileSync(`${__dirname}/../app/(tabs)/bookings/[id].tsx`, "utf8");
    expect(src).not.toContain('<Chip label="Live"');
    expect(src).toContain("<VisitScene ");
  });
});

describe("a car that stays to dry", () => {
  const visit = { scheduledAt: "2026-12-21T03:30:00.000Z", estimatedEndAt: "2026-12-21T11:30:00.000Z", estimatedEndDate: "2026-12-21", estimatedEndTime: "17:00" };
  it("goes home on its day, never at the hour the bay work ends", () => {
    expect(expectedReady({ ...visit, stay: { days: 2, until: "2026-12-23" } })).toEqual({ date: "2026-12-23", time: null });
    expect(readyRowTitle("running", true)).toBe("Goes home");
    expect(expectedReady(visit)).toEqual({ date: "2026-12-21", time: "17:00" });
  });
});

describe("booking page text stays readable in Night", () => {
  const src = readFileSync(`${__dirname}/../app/(tabs)/bookings/[id].tsx`, "utf8");
  it("Time, Duration, Expected ready and Payment rows use the stronger detail tone", () => {
    // The facts are one shared list, dark on white; only the money table keeps its own rows.
    expect(src).toContain(`<Row detailTone="secondary" title="Payment"`);
    for (const t of ['label: "Slot"', 'label: stay ? "Stays with us" : "Takes"', '"Planned finish" : readyRowTitle(vt?.phase, !!stay)']) expect(src).toContain(t);
    expect(src).not.toContain('title="Time"');
  });
  it("the reschedule explanation is not tertiary", () => {
    expect(src).not.toMatch(/tone="tertiary">\{rescheduleEligibility\.reason\}/);
    expect(src).not.toMatch(/tone="tertiary">Payment status is/);
  });
});

import { readFileSync as _rf } from "node:fs";
import { join as _join } from "node:path";
describe("refund notices (source guard, not rendered proof)", () => {
  const src = _rf(_join(__dirname, "../app/(tabs)/bookings/[id].tsx"), "utf8");
  it("drops the unfulfillable promise and states provider status only", () => {
    expect(src).not.toContain("We will update here when it is complete");
    // The backend writes "requested" at reserve time: the recorded-request
    // notice must actually fire for it, and must not promise payment.
    expect(src).toContain('booking.refundStatus === "requested"');
    expect(src.slice(src.indexOf('booking.refundStatus === "requested"'), src.indexOf('booking.refundStatus === "requested"') + 200)).toContain("Your refund request is recorded");
    expect(src).toContain("Razorpay reports your refund as processed");
    // initiated is written by the MANUAL cash/UPI path too: the notice must
    // stay mechanism-neutral and must not claim the provider accepted it.
    expect(src).not.toContain("Razorpay has accepted your refund");
    expect(src).toContain("The studio has recorded your refund");
    expect(src).not.toMatch(/\d+\s*(-\s*\d+\s*)?(working |business )?days/i.exec(src.slice(src.indexOf('refundStatus === "processed"'), src.indexOf('refundStatus === "processed"') + 300))?.[0] ?? "NOPE_XYZ");
  });
});

it("the charge leaves out pickup and drop, and follows the discount and tax", () => {
  const booking = { ...b(2, "CONFIRMED", 115050), paymentStatus: "paid", combinedPayment: { version: 2, choice: "full", totalPaise: 115050, payNowPaise: 115050, balancePaise: 0 }, priceBreakdown: { subtotal: 107500, pickupFee: 2500, dropFee: 5000, membershipDiscount: 10000, taxRatePercent: 18, addOns: [] }, cancelCategories: ["ceramic"] } as unknown as Booking;
  expect(cancelState(booking, now, "ceramic")).toMatchObject({ feePaise: 10620, refundPaise: 104430, freeUntilMs: Date.parse(booking.scheduledAt) - 24 * H });
});
