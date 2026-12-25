import { describe, expect, it } from "vitest";
import { countedMinutes, leftAt, timeText } from "./staff-hours.js";
import { movesCars, workBayTypes, workTeam, workWord, writesPrices } from "./staff-work.js";
import { datesBetween } from "./staff-asks.js";

// Open 10:00 to 21:00 in India.
const at = (clock: string) => `2026-12-24T${clock}:00.000Z`;
const day = { opensAt: at("04:30"), closesAt: at("15:30"), checkInAt: at("04:00"), checkOutAt: null as string | null, breaks: [] as { startedAt: string; endedAt: string | null }[] };
const now = (clock: string) => Date.parse(at(clock));

describe("hours inside opening time", () => {
  it("an early start counts from opening and a late end stops at closing", () => {
    expect(countedMinutes(day, now("05:30"))).toBe(60);
    expect(countedMinutes({ ...day, checkOutAt: at("17:00") }, now("18:00"))).toBe(660);
    expect(countedMinutes({ ...day, checkInAt: at("05:30"), checkOutAt: at("13:30") }, now("18:00"))).toBe(480);
  });
  it("ends the day at closing for someone who forgot, and not a minute earlier", () => {
    expect(leftAt(day, now("15:29"))).toBeNull();
    expect(leftAt(day, now("15:30"))).toBe(at("15:30"));
    expect(countedMinutes(day, now("20:00"))).toBe(660);
    expect(leftAt({ ...day, checkOutAt: at("12:00") }, now("20:00"))).toBe(at("12:00"));
    expect(leftAt({ ...day, checkInAt: null }, now("20:00"))).toBeNull();
  });
  it("takes breaks off, and a forgotten break is one hour at most", () => {
    expect(countedMinutes({ ...day, breaks: [{ startedAt: at("07:30"), endedAt: at("08:00") }] }, now("08:30"))).toBe(210);
    expect(countedMinutes({ ...day, breaks: [{ startedAt: at("07:30"), endedAt: null }] }, now("10:30"))).toBe(180);
    expect(countedMinutes({ ...day, breaks: [{ startedAt: at("07:30"), endedAt: null }] }, now("20:00"))).toBe(600);
    // A break before opening time was never counted, so it takes nothing off.
    expect(countedMinutes({ ...day, breaks: [{ startedAt: at("04:05"), endedAt: at("04:20") }] }, now("05:30"))).toBe(60);
  });
  it("counts the whole time on a day the studio is closed", () => {
    expect(countedMinutes({ ...day, opensAt: null, closesAt: null, checkOutAt: at("06:00") }, now("20:00"))).toBe(120);
  });
  it("writes time in words", () => { expect([30, 60, 90].map(timeText)).toEqual(["30 min", "1 h", "1 h 30 min"]); });
});

describe("what each person does", () => {
  it("washers see washing, detailers wash and protect, the garage sees the garage", () => {
    expect(workBayTypes({ work: "washer" })).toEqual(["wash"]);
    expect(workBayTypes({ work: "detailer" })).toEqual(["wash", "protection"]);
    expect(workBayTypes({ work: "garage_helper" })).toEqual(["general"]);
    expect(workBayTypes({ team: "garage" })).toEqual(["general"]);
    expect(workBayTypes({})).toBeNull();
    expect([workTeam("washer"), workTeam("garage_manager"), workTeam(null)]).toEqual(["studio", "garage", "both"]);
  });
  it("detailers and the garage manager write prices; helpers do not move cars", () => {
    expect((["washer", "detailer", "garage_manager", "garage_helper"] as const).map((work) => writesPrices({ work }))).toEqual([false, true, true, false]);
    expect(writesPrices({ team: "studio" })).toBe(true);
    expect((["washer", "garage_manager", "garage_helper"] as const).map((work) => movesCars({ work }))).toEqual([true, true, false]);
    expect([workWord({ work: "garage_manager" }), workWord({ team: "studio" }), workWord({})]).toEqual(["Garage manager", "Studio team", "All work"]);
  });
  it("lists the days of a leave", () => { expect(datesBetween("2026-12-30", "2027-01-01")).toEqual(["2026-12-30", "2026-12-31", "2027-01-01"]); expect(datesBetween("2026-12-30", "2026-12-30")).toHaveLength(1); });
});
