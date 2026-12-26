import { describe, expect, it } from "vitest";
import { nextVisitDay, reminderAfterDays, selectWinbackTargets, usualGapDays } from "@autodeck/core";
import { WINBACK_TITLE, winbackBody } from "../../lib/winback.js";

const DAY = 86_400_000, now = Date.parse("2026-10-16T06:00:00Z");
const ago = (d: number) => new Date(now - d * DAY).toISOString();
const base = { skip: new Set<string>(), lastNudge: {}, now };

describe("the one reminder to come back", () => {
  it("knows a habit only after three visits, and two on one day are one", () => {
    expect(usualGapDays([ago(40), ago(20)])).toBeNull();
    expect(usualGapDays([ago(20), ago(20), ago(0)])).toBeNull();
    expect(usualGapDays([ago(90), ago(65), ago(40), ago(15)])).toBe(25);
  });
  it("waits a week past their habit, never sooner than 30 days or later than 60", () => {
    expect(reminderAfterDays([ago(10)])).toBe(60);
    expect(reminderAfterDays([ago(100), ago(65), ago(30)])).toBe(42);
    expect(reminderAfterDays([ago(21), ago(14), ago(7)])).toBe(30);
    expect(reminderAfterDays([ago(400), ago(200), ago(1)])).toBe(60);
  });
  it("writes once for each time away, and not to people we already hear from", () => {
    const visits = { new: [ago(20)], away: [ago(61)], told: [ago(70)], back: [ago(200), ago(65)], booked: [ago(80)], bad: ["nope"] };
    expect(selectWinbackTargets({ ...base, visits, skip: new Set(["booked"]), lastNudge: { told: ago(5), back: ago(100) } })).toEqual(["away", "back"]);
    expect(selectWinbackTargets({ ...base, visits: { told: [ago(400)] }, lastNudge: { told: ago(300) } })).toEqual([]);
  });
  it("says when they were last here, and offers nothing", () => {
    expect(winbackBody("2026-08-12T10:00:00Z")).toBe("You were last here on 12 August. Pick a time that suits you.");
    expect(`${WINBACK_TITLE} ${winbackBody(ago(60))}`).not.toMatch(/off\b|%|discount|free|Rs|₹/i);
  });
  it("opens the next visit on a sensible day", () => {
    expect(nextVisitDay([ago(0)], false, now)).toBe("2026-11-15");
    expect(nextVisitDay([ago(0)], true, now)).toBe("2026-10-30");
    expect(nextVisitDay([ago(90)], false, now)).toBe("2026-10-16");
    expect(nextVisitDay([ago(42), ago(21), ago(0)], false, now)).toBe("2026-11-06");
  });
});
