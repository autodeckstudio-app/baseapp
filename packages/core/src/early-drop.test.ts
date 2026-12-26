import { describe, expect, it } from "vitest";
import { cameBeforeItsDay, dropDayBefore, earlyDropFor, earlyToday, isKeptOutside, startsWord } from "./early-drop.js";
import { bookedTimePassed, sameDayMoveDate } from "./arrival-policy.js";
import { isBookingLateToday, isBookingMissed, needsNewTime } from "./constants.js";
import type { StudioDays } from "./car-stay.js";
import { carStep } from "./car-step.js";

// 5 January 2027 is a Tuesday. The studio is open every day but Monday here.
const studio: StudioDays = { holidays: ["2027-01-03"], operatingHours: ([0, 1, 2, 3, 4, 5, 6] as const).map((dayOfWeek) => ({ dayOfWeek, open: "10:00", close: dayOfWeek === 0 ? "19:00" : "21:00", closed: dayOfWeek === 1 })) };
const booking = { status: "CONFIRMED", scheduledDate: "2027-01-07", scheduledAt: "2027-01-07T04:30:00.000Z" };
const at = (iso: string) => Date.parse(iso);

describe("bring it the evening before", () => {
  it("is the last open day, past closed days and holidays", () => {
    expect(dropDayBefore("2027-01-07", studio)).toMatchObject({ day: "2027-01-06", close: "21:00", closesAtMs: at("2027-01-06T15:30:00Z") });
    expect(dropDayBefore("2027-01-05", studio)).toMatchObject({ day: "2027-01-02" });
    expect(dropDayBefore("2027-01-05", { ...studio, operatingHours: studio.operatingHours.map((h) => ({ ...h, closed: true })) })).toBeNull();
  });
  it("is for bigger work only, until that day closes", () => {
    const now = at("2027-01-04T06:00:00Z");
    for (const kind of ["ppf", "ceramic", "coating", "garage", "modifications"]) expect(earlyDropFor(booking, [kind], studio, now), kind).toEqual({ day: "2027-01-06", close: "21:00" });
    expect(earlyDropFor(booking, ["washing"], studio, now)).toBeNull();
    expect(earlyDropFor(booking, ["washing", "ppf"], studio, now)).not.toBeNull();
    expect(earlyDropFor(booking, ["ppf"], studio, at("2027-01-06T15:29:00Z"))).not.toBeNull();
    expect(earlyDropFor(booking, ["ppf"], studio, at("2027-01-06T15:30:00Z"))).toBeNull();
  });
  it("never for an order, a kept booking, a shared visit or a car that is here", () => {
    const now = at("2027-01-04T06:00:00Z");
    for (const more of [{ waitingSince: "x" }, { visitId: "v" }, { droppedOffAt: "x" }, { status: "PENDING" }]) expect(earlyDropFor({ ...booking, ...more }, ["ppf"], studio, now)).toBeNull();
  });
  it("offers to keep a car only when it comes on an earlier day", () => {
    const job = { status: "PENDING_VEHICLE", bookingId: "b", scheduledDate: "2027-01-07" };
    expect(cameBeforeItsDay(job, "2027-01-06")).toBe(true);
    expect(cameBeforeItsDay(job, "2027-01-07")).toBe(false);
    expect(cameBeforeItsDay({ ...job, droppedOffAt: "x" }, "2027-01-06")).toBe(false);
  });
  it("a car that is with us is never late, missed or asked for a new time", () => {
    const here = { ...booking, droppedOffAt: "2027-01-06T13:00:00.000Z", paymentStatus: "paid", cancelCategories: ["ppf"] }, late = at("2027-01-07T08:00:00Z"), after = at("2027-01-09T08:00:00Z");
    expect(bookedTimePassed(booking, null, late)).toBe(true);
    expect(bookedTimePassed(here, null, late)).toBe(false);
    expect(sameDayMoveDate(here, null, at("2027-01-07T03:00:00Z"))).toBeNull();
    expect(isBookingLateToday(here, late)).toBe(false);
    expect(isBookingMissed(here, after)).toBe(false);
    expect(needsNewTime(here, after)).toBe(false);
  });
  it("the floor sees it as a car to put in a bay, with the day it starts", () => {
    const job = { status: "PENDING_VEHICLE" as const, scheduledDate: "2027-01-07", scheduledAt: booking.scheduledAt, droppedOffAt: "2027-01-06T13:00:00.000Z" };
    expect(isKeptOutside(job)).toBe(true);
    expect(carStep(job)).toBe("bay");
    expect(startsWord(job, at("2027-01-06T14:00:00Z"))).toBe("Starts Thursday, 10:00");
    expect(startsWord(job, at("2027-01-07T03:00:00Z"))).toBe("Starts 10:00");
    expect(earlyToday(job, "2027-01-06")).toBe(true);
    expect(earlyToday({ ...job, droppedOffAt: null, dropOffDay: "2027-01-06" }, "2027-01-06")).toBe(true);
    expect(earlyToday({ ...job, droppedOffAt: null, dropOffDay: "2027-01-06" }, "2027-01-05")).toBe(false);
    expect(earlyToday(job, "2027-01-07")).toBe(false);
  });
});
