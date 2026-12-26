import { describe, expect, it } from "vitest";
import { isBookingLateToday, isBookingMissed, needsNewTime } from "./constants.js";
import { carsFinished } from "./car-lead.js";
import { mergeFloorJobs } from "./floor-jobs.js";
import { keptForNewTime } from "./kept-visits.js";

const b = (o: object = {}) => ({ status: "CONFIRMED", scheduledAt: "2026-11-05T05:00:00.000Z", paymentStatus: "unpaid", cancelCategories: ["washing"], ...o });
const OPEN = Date.parse("2026-11-05T15:00:00Z"), CLOSED = Date.parse("2026-11-05T15:30:00Z");

describe("what waits and what ends when the car does not come (owner, 25 Dec 2026)", () => {
  it.each([
    ["unpaid wash or detail", {}, false],
    ["paid wash", { paymentStatus: "paid" }, true], ["wash with the advance paid", { advancePaidAt: "2026-11-01T00:00:00Z" }, true],
    ["film", { cancelCategories: ["ppf"] }, true], ["garage", { cancelCategories: ["garage"] }, true], ["modification", { cancelCategories: ["modifications"] }, true],
    ["wash with film in one visit", { cancelCategories: ["washing", "ppf"] }, true],
    ["not confirmed yet", { status: "PENDING", cancelCategories: ["ppf"] }, false],
  ])("%s", (_name, more, kept) => {
    expect(keptForNewTime(b(more))).toBe(kept);
    expect(needsNewTime(b(more), OPEN)).toBe(false); expect(isBookingMissed(b(more), OPEN)).toBe(false);
    expect(needsNewTime(b(more), CLOSED)).toBe(kept); expect(isBookingMissed(b(more), CLOSED)).toBe(!kept);
  });
  it("a day we could not do: it needs a new time at once, not only after the old day has passed", () => {
    const asked = b({ waitingSince: "2026-11-01T05:00:00Z" }), before = Date.parse("2026-11-02T05:00:00Z"), sameDay = Date.parse("2026-11-05T06:00:00Z");
    expect(needsNewTime(asked, before)).toBe(true); expect(isBookingMissed(asked, CLOSED)).toBe(false);
    expect(isBookingLateToday(asked, sameDay)).toBe(false); expect(isBookingLateToday(b(), sameDay)).toBe(true);
    expect(needsNewTime({ ...asked, order: { step: "ordered" } } as never, before)).toBe(false);
  });
  it("a kept booking is on no day's floor", () => {
    const job = { id: "j", status: "PENDING_VEHICLE", scheduledDate: "2026-11-05", estimatedEndDate: "2026-11-05", scheduledAt: "x", statusHistory: [] };
    expect(mergeFloorJobs([job] as never, [job] as never, "2026-11-05", true)).toHaveLength(1);
    const kept = { ...job, waitingSince: "2026-11-05T15:30:00Z" };
    expect(mergeFloorJobs([kept] as never, [kept] as never, "2026-11-05", true)).toHaveLength(0);
  });
});

describe("cars finished in a month", () => {
  const car = (id: string | null, status: string, ...history: [string, string][]) => ({ assignedEmployeeId: id, leadName: id, status, statusHistory: history.map(([s, changedAt]) => ({ status: s, changedAt, changedBy: "u", notes: null })) }) as never;
  it("counts a car once, on the India day its work was done, for the person who had it", () => {
    const n = carsFinished([
      car("jay", "DELIVERED", ["READY_FOR_DELIVERY", "2026-11-10T10:00:00Z"], ["DELIVERED", "2026-12-01T10:00:00Z"]),
      car("jay", "READY_FOR_DELIVERY", ["READY_FOR_DELIVERY", "2026-11-03T10:00:00Z"], ["IN_PROGRESS", "2026-11-03T11:00:00Z"], ["READY_FOR_DELIVERY", "2026-11-04T10:00:00Z"]),
      car("raj", "DELIVERED", ["READY_FOR_DELIVERY", "2026-10-31T19:00:00Z"]), // 1 Nov, 12:30 am in India
      car("raj", "IN_PROGRESS", ["READY_FOR_DELIVERY", "2026-11-05T10:00:00Z"], ["IN_PROGRESS", "2026-11-05T11:00:00Z"]),
      car("raj", "DELIVERED", ["READY_FOR_DELIVERY", "2026-12-02T10:00:00Z"]),
      car(null, "DELIVERED", ["READY_FOR_DELIVERY", "2026-11-05T10:00:00Z"]),
    ], "2026-11");
    expect(Object.fromEntries(n)).toEqual({ jay: 2, raj: 1 });
  });
});
