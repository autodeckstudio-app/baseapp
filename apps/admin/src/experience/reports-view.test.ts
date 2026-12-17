import { describe, expect, it } from "vitest";
import { monthDays, shortRupees } from "./ReportsView";

describe("reports helpers", () => {
  it("writes short money", () => {
    expect(shortRupees(85000)).toBe("₹850");
    expect(shortRupees(4200000)).toBe("₹42k");
    expect(shortRupees(36200000)).toBe("₹3.62 lakh");
    expect(shortRupees(10000000)).toBe("₹1 lakh");
  });
  it("lists every day of the month, quiet days at zero", () => {
    const d = monthDays("2026-02", { "2026-02-03": 500 });
    expect(d).toHaveLength(28);
    expect(d[2]).toEqual({ day: "2026-02-03", n: 3, paise: 500 });
    expect(d[0]!.paise).toBe(0);
    expect(monthDays("2026-12", {})).toHaveLength(31);
  });
});
