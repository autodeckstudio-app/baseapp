import { describe, expect, it } from "vitest";
import type { AttendanceRecord } from "@autodeck/core";
import { closedForMe, minutesOn, weekBars, weekDays } from "./my-week";

const rec = (o: Partial<AttendanceRecord>) => ({ checkInAt: null, checkOutAt: null, workedMinutes: 0, breaks: [], ...o }) as AttendanceRecord;

describe("my week", () => {
  it("runs Monday to Sunday, also when today is a Sunday", () => {
    expect(weekDays("2026-12-24")).toEqual(["2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25", "2026-12-26", "2026-12-27"]);
    expect(weekDays("2026-12-27")[0]).toBe("2026-12-21");
  });
  it("counts today from check in, and past days from the saved hours", () => {
    const now = Date.parse("2026-12-24T09:30:00Z");
    expect(minutesOn(rec({ checkInAt: "2026-12-24T03:30:00Z" }), now)).toBe(360);
    expect(minutesOn(rec({ checkInAt: "x", checkOutAt: "y", workedMinutes: 480 }), now)).toBe(480);
    expect(minutesOn(null, now)).toBe(0);
    const w = weekBars({ "2026-12-21": rec({ checkInAt: "x", checkOutAt: "y", workedMinutes: 700 }) }, rec({ checkInAt: "2026-12-24T03:30:00Z" }), "2026-12-24", now);
    expect(w.bars).toHaveLength(6);
    expect(w.bars[0]).toMatchObject({ label: "Mon", share: 1 });
    expect(w.bars[3]).toMatchObject({ today: true, spoken: "Thursday, 6 h 0 min" });
    expect(w.total).toBe("17 h 40 min");
  });
});

describe("breaks and forgotten days", () => {
  const at = (iso: string) => Date.parse(iso);
  it("a running day does not count breaks, open or done", () => {
    const r = { checkInAt: "2026-12-25T04:00:00Z", checkOutAt: null, workedMinutes: 0, breaks: [{ startedAt: "2026-12-25T06:00:00Z", endedAt: "2026-12-25T06:30:00Z" }, { startedAt: "2026-12-25T07:00:00Z", endedAt: null }] } as never;
    expect(minutesOn(r, at("2026-12-25T08:00:00Z"))).toBe(150);
  });
  it("names the last day that was closed for them", () => {
    const day = (date: string, autoClosed?: boolean) => ({ date, checkOutAt: `${date}T13:30:00Z`, ...(autoClosed ? { autoClosed } : {}) });
    expect(closedForMe({ a: day("2026-12-22", true), b: day("2026-12-23", true), c: day("2026-12-24") } as never)).toEqual({ day: "Wednesday", at: "2026-12-23T13:30:00Z" });
    expect(closedForMe({})).toBeNull();
  });
});
