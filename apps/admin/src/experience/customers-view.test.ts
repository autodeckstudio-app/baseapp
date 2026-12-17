import { describe, expect, it } from "vitest";
import { lastVisitLabel } from "./OfficeViews";

describe("customers last visit", () => {
  const now = new Date("2026-12-17T08:00:00Z"); // 1:30 pm in Ahmedabad
  it("says Today, Yesterday, or the date", () => {
    expect(lastVisitLabel("2026-12-17T03:00:00Z", now)).toBe("Today");
    expect(lastVisitLabel("2026-12-16T10:00:00Z", now)).toBe("Yesterday");
    expect(lastVisitLabel("2026-12-14T10:00:00Z", now)).toBe("14 Dec");
    expect(lastVisitLabel("2025-11-30T10:00:00Z", now)).toBe("30 Nov 2025");
  });
  it("uses the studio's date, not UTC", () => {
    expect(lastVisitLabel("2026-12-16T19:00:00Z", now)).toBe("Today"); // 12:30 am on the 17th in Ahmedabad
  });
});
