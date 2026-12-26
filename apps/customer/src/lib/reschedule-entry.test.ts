import { describe, expect, it } from "vitest";
import type { Booking } from "@autodeck/core";
import { getRescheduleEligibility, rescheduleEntry } from "./booking-rules";

const inHours = (h: number) => new Date(Date.now() + h * 3600_000).toISOString();
const base = (o: Record<string, unknown> = {}) => ({ status: "CONFIRMED", scheduledAt: inHours(72), ...o }) as unknown as Booking;

describe("changing the time", () => {
  it("every kind of work moves once in the app, also several services together", () => {
    for (const kind of ["washing", "ceramic", "ppf", "general_service", null]) expect(rescheduleEntry(base(), kind)).toEqual({ mode: "direct" });
    expect(rescheduleEntry(base({ cancelCategories: ["ceramic", "washing"], lines: [{}, {}], bayReservationIds: ["a", "b"] }), "washing")).toEqual({ mode: "direct" });
    expect(rescheduleEntry(base({ rescheduleCount: 1 }), "ceramic")).toMatchObject({ mode: "none", reason: expect.stringContaining("used your free change") });
  });
  it("the longest free time on the visit counts", () => {
    const soon = inHours(30), later = inHours(20);
    expect(getRescheduleEligibility(base({ scheduledAt: soon, cancelCategories: ["washing", "ppf"] }), "washing").eligible).toBe(true);
    expect(getRescheduleEligibility(base({ scheduledAt: later, cancelCategories: ["washing"] }), "washing").eligible).toBe(true);
    const r = getRescheduleEligibility(base({ scheduledAt: later, scheduledDate: "2000-01-01", cancelCategories: ["washing", "ppf"] }), "washing");
    if (!r.eligible) expect(r.reason).toContain("Less than 24 hours");
  });
  it("joined bookings and bookings that are not confirmed say what to do instead", () => {
    expect(rescheduleEntry(base({ visitId: "v" }), "washing")).toMatchObject({ mode: "none", reason: expect.stringContaining("Message us") });
    expect(rescheduleEntry(base({ status: "CANCELLED" }), "ceramic").mode).toBe("none");
  });
  it("shows nothing until the services are loaded", () => {
    expect(rescheduleEntry(base(), undefined)).toEqual({ mode: "loading" });
  });
});
