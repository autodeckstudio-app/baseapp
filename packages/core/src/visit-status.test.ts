import { describe, expect, it } from "vitest";
import { BOOKING_STATUS_TRANSITIONS, JOB_STATUS_TRANSITIONS } from "./constants.js";
import { bookingStatusAfterJob, isBookingTransition } from "./visit-status.js";
import type { BookingStatus } from "./types/booking.js";
import type { JobStatus } from "./types/job.js";

describe("visit status", () => {
  it("a job move writes the booking only on arrival and delivery", () => {
    const moves = Object.keys(JOB_STATUS_TRANSITIONS).flatMap((from) => (JOB_STATUS_TRANSITIONS[from] ?? []).map((to) => [from, to] as [JobStatus, JobStatus]));
    const writes = moves.map(([, to]) => bookingStatusAfterJob(to)).filter(Boolean);
    expect(new Set(writes)).toEqual(new Set(["ACTIVE", "COMPLETED"]));
  });
  it("every booking write from a job move is a legal booking transition", () => {
    // A car arrives while the booking is CONFIRMED; it is delivered while ACTIVE.
    const before: Record<string, BookingStatus> = { ACTIVE: "CONFIRMED", COMPLETED: "ACTIVE" };
    for (const to of ["VEHICLE_RECEIVED", "DELIVERED"] as JobStatus[]) {
      const next = bookingStatusAfterJob(to);
      if (!next) throw new Error(`no booking write for ${to}`);
      const from = before[next];
      if (!from) throw new Error(`no prior state for ${next}`);
      expect(isBookingTransition(from, next)).toBe(true);
    }
  });
  it("finished states are final in both tables", () => {
    expect(JOB_STATUS_TRANSITIONS["DELIVERED"]).toEqual([]);
    expect(JOB_STATUS_TRANSITIONS["CANCELLED"]).toEqual([]);
    for (const s of ["COMPLETED", "CANCELLED", "EXPIRED"]) expect(BOOKING_STATUS_TRANSITIONS[s] ?? []).toEqual([]);
  });
});
