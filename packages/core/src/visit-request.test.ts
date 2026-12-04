import { describe, expect, it } from "vitest";
import { canPlanVisit, isFreeInspection, visitDays, visitWindowIssue, type VisitWindow } from "./visit-request";
import type { OperatingHours } from "./types";

const hours: OperatingHours[] = [0, 1, 2, 3, 4, 5, 6].map((d) => ({ dayOfWeek: d as 0, open: "10:00", close: "19:00", closed: d === 2 }));
// 2026-12-03 is a Thursday; 2026-12-08 is a Tuesday (closed).
const base = { today: "2026-12-03", nowTime: "09:00", operatingHours: hours, holidays: ["2026-12-05"] };
const at = (day: string, window: VisitWindow, extra: Partial<typeof base> & { booked?: number } = {}) => visitWindowIssue({ ...base, day, window, ...extra });

describe("visit windows", () => {
  it("lists 14 days from today", () => {
    expect(visitDays("2026-12-30")).toHaveLength(14);
    expect(visitDays("2026-12-30")[2]).toBe("2027-01-01");
  });
  it("offers open windows and refuses past, far, holiday, closed and full ones", () => {
    expect(at("2026-12-03", "morning")).toBeNull();
    expect(at("2026-12-03", "evening")).toBeNull(); // 17:00-20:00 overlaps a 19:00 close
    expect(at("2026-12-03", "morning", { nowTime: "13:00" })).toBe("past");
    expect(at("2026-12-03", "afternoon", { nowTime: "13:30" })).toBeNull();
    expect(at("2026-12-02", "morning")).toBe("past");
    expect(at("2026-12-17", "morning")).toBe("too_far");
    expect(at("2026-12-05", "morning")).toBe("holiday");
    expect(at("2026-12-08", "morning")).toBe("closed");
    expect(visitWindowIssue({ ...base, day: "2026-12-04", window: "evening", operatingHours: hours.map((h) => ({ ...h, close: "17:00" })) })).toBe("closed");
    expect(at("2026-12-04", "morning", { booked: 4 })).toBe("full");
    expect(at("2026-12-04", "morning", { booked: 3 })).toBeNull();
    expect(at("2026-13-40", "morning")).toBe("bad_day");
  });
  it("plans any bookable service and marks quote work as a free inspection", () => {
    const s = { active: true, catalogueEntryKind: undefined, customerMenu: undefined, priceOnRequest: true };
    expect(isFreeInspection(s as never)).toBe(true);
    expect(canPlanVisit({ ...s, priceOnRequest: false } as never)).toBe(true);
    expect(isFreeInspection({ ...s, priceOnRequest: false } as never)).toBe(false);
    expect(canPlanVisit({ ...s, catalogueEntryKind: "enquiry" } as never)).toBe(false);
    expect(canPlanVisit({ ...s, customerMenu: { bookingMode: "walk_in" } } as never)).toBe(false);
  });
});
