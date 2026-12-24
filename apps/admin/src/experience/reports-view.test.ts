import { describe, expect, it } from "vitest";
import { monthDays, monthLabel, shiftMonth } from "./ReportsView";

describe("reports helpers", () => {
  it("steps from month to month across a year", () => {
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
    expect(monthLabel("2026-12")).toBe("December 2026");
  });
  it("lists every day of the month, quiet days at zero", () => {
    const d = monthDays("2026-02", { "2026-02-03": 500 });
    expect(d).toHaveLength(28);
    expect(d[2]).toEqual({ day: "2026-02-03", n: 3, paise: 500 });
    expect(d[0]!.paise).toBe(0);
    expect(monthDays("2026-12", {})).toHaveLength(31);
  });
});
