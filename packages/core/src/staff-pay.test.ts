import { describe, expect, it } from "vitest";
import type { AttendanceRecord } from "./types/attendance.js";
import { monthPay, payDue, type StaffPayTerms } from "./staff-pay.js";
import { carLead, carWorkers, workedOn } from "./car-lead.js";

// December 2026 has 31 days; the 6th, 13th, 20th and 27th are Sundays, so 27 working days for someone off on Sunday.
const terms: StaffPayTerms = { monthlyPaise: 2_700_000, dayOff: 0, from: "2026-12-01" };
const day = (date: string, status: AttendanceRecord["status"] = "PRESENT", over: Partial<AttendanceRecord> = {}): AttendanceRecord => ({
  id: date, tenantId: "t", studioId: "s", employeeId: "e", employeeAuthUid: "u", date, status, checkInAt: `${date}T04:30:00.000Z`, checkOutAt: `${date}T13:30:00.000Z`,
  breaks: [], workedMinutes: 540, notes: null, markedBy: "u", createdAt: "", updatedAt: "", ...over,
});
const all = (skip: string[] = []) => Array.from({ length: 31 }, (_, i) => `2026-12-${String(i + 1).padStart(2, "0")}`).filter((d) => ![6, 13, 20, 27].includes(Number(d.slice(8))) && !skip.includes(d)).map((d) => day(d));
const month = (over: Partial<Parameters<typeof monthPay>[0]> = {}) => monthPay({ month: "2026-12", today: "2027-01-02", terms, holidays: [], records: all(), leftOn: null, ...over });

describe("pay from attendance", () => {
  it("a full month is the full salary", () => {
    expect(month()).toMatchObject({ workingDays: 27, halves: 54, earnedPaise: 2_700_000 });
    expect(month().days.some((d) => d.check)).toBe(false);
  });
  it("a missed day takes off one day's pay and is shown to the office", () => {
    const m = month({ records: all(["2026-12-10"]) });
    expect(m.earnedPaise).toBe(2_600_000);
    expect(m.days.filter((d) => d.check).map((d) => [d.date, d.check])).toEqual([["2026-12-10", "no_record"]]);
  });
  it("paid leave counts, a half day counts half, away does not", () => {
    const m = month({ records: [...all(["2026-12-10", "2026-12-11", "2026-12-12"]), day("2026-12-10", "ON_LEAVE"), day("2026-12-11", "HALF_DAY"), day("2026-12-12", "ABSENT")] });
    expect(m.halves).toBe(48 + 2 + 1);
    expect(m.earnedPaise).toBe(2_550_000);
  });
  it("a day worked on their day off adds one day, leave on it does not", () => {
    expect(month({ records: [...all(), day("2026-12-06")] }).earnedPaise).toBe(2_800_000);
    expect(month({ records: [...all(), day("2026-12-06", "ON_LEAVE")] }).earnedPaise).toBe(2_700_000);
  });
  it("a studio holiday is not a missed day", () => {
    expect(month({ holidays: ["2026-12-25"], records: all(["2026-12-25"]) })).toMatchObject({ workingDays: 26, earnedPaise: 2_700_000 });
  });
  it("someone who joined or left in the month is paid for their days", () => {
    const joined = month({ terms: { ...terms, from: "2026-12-14" }, records: all().filter((r) => r.date >= "2026-12-14") });
    expect(joined.days[0]?.date).toBe("2026-12-14");
    expect(joined.earnedPaise).toBe(1_600_000);
    expect(month({ leftOn: "2026-12-05", records: all().filter((r) => r.date <= "2026-12-05") })).toMatchObject({ halves: 10, earnedPaise: 500_000 });
  });
  it("points at days to look at without changing the pay", () => {
    const m = month({ records: all().map((r) => (r.date === "2026-12-02" ? { ...r, autoClosed: true } : r.date === "2026-12-03" ? { ...r, workedMinutes: 90 } : r.date === "2026-12-04" ? { ...r, workedMinutes: 90, correctedAt: "x" } : r)) });
    expect(m.earnedPaise).toBe(2_700_000);
    expect(m.days.filter((d) => d.check).map((d) => d.check)).toEqual(["short"]);
  });
  it("pays extra time only once the office said yes, at the rate it set", () => {
    // Open 10 to 19, nine hours. One day is 1,00,000 paise, so three extra hours are a third of a day.
    const extra = (status: "asked" | "approved" | "declined") => all().map((r) => (r.date === "2026-12-02" ? { ...r, opensAt: "2026-12-02T04:30:00.000Z", closesAt: "2026-12-02T13:30:00.000Z", overtime: { minutes: 180, note: "Film", status, askedAt: "x", decidedAt: null } } : r));
    const asked = month({ records: extra("asked") });
    expect(asked).toMatchObject({ overtimeMinutes: 0, overtimePaise: 0, earnedPaise: 2_700_000 });
    expect(asked.days.find((d) => d.check)?.check).toBe("overtime");
    expect(month({ records: extra("declined") }).overtimePaise).toBe(0);
    expect(month({ records: extra("approved") })).toMatchObject({ overtimeMinutes: 180, overtimePaise: 33_300, earnedPaise: 2_700_000 });
    expect(month({ records: extra("approved"), terms: { ...terms, overtimeTimes: 1.5 } }).overtimePaise).toBe(50_000);
  });
  it("counts only up to today, and nothing without a salary", () => {
    expect(month({ today: "2026-12-05", records: all().filter((r) => r.date <= "2026-12-05") }).halves).toBe(10);
    expect(month({ terms: null }).earnedPaise).toBe(0);
    // Nothing hangs on a missing day until there is a salary.
    expect(month({ terms: null, records: [] }).days.some((d) => d.check)).toBe(false);
  });
  it("takes advances off and never asks for less than nothing", () => {
    expect(payDue({ earnedPaise: 1000, overtimePaise: 100, advancePaise: 300, extraPaise: 50 })).toEqual({ duePaise: 850, overPaise: 0 });
    expect(payDue({ earnedPaise: 1000, overtimePaise: 0, advancePaise: 1300, extraPaise: 0 })).toEqual({ duePaise: 0, overPaise: 300 });
  });
});

describe("who has a car", () => {
  const tick = (by: string, byName: string, at: string, waiting?: string) => ({ by, byName, at, ...(waiting ? { waiting } : {}) });
  const job = { assignedEmployeeId: "e1", leadName: "Asha", workSteps: { a: tick("u1", "Asha", "1"), b: tick("u2", "Bir", "2"), c: tick("u2", "Bir", "3"), d: tick("u3", "Cee", "4", "Monday") } };
  it("shows one person, and nobody on old jobs without a name", () => {
    expect(carLead(job)).toEqual({ id: "e1", name: "Asha" });
    expect(carLead({ assignedEmployeeId: "u1" })).toBeNull();
  });
  it("counts work by who ticked it, not parts still on their way", () => {
    expect(carWorkers(job).map((w) => [w.name, w.steps])).toEqual([["Bir", 2], ["Asha", 1]]);
    expect(workedOn(job, { id: "e2", authUid: "u2" })).toBe(true);
    expect(workedOn(job, { id: "e3", authUid: "u3" })).toBe(false);
    expect(workedOn(job, { id: "e4", authUid: "" })).toBe(false);
  });
});
