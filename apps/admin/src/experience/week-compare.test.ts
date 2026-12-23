import { expect, it } from "vitest";
import { weekCompare, weekCompareText } from "./week-compare";

it("compares the last seven days with the seven before, across a month end", () => {
  const byDay = { "2026-10-20": 999, "2026-10-21": 100, "2026-10-27": 100, "2026-10-28": 150, "2026-11-03": 150, "2026-11-04": 999 };
  const c = weekCompare(byDay, "2026-11-03");
  expect(c).toEqual({ thisWeek: 300, lastWeek: 200, change: 50 });
  expect(weekCompareText(c)).toBe("50% more than the week before");
});
it("never invents a percentage when there is nothing to compare with", () => {
  expect(weekCompareText(weekCompare({ "2026-11-03": 5 }, "2026-11-03"))).toBe("Nothing taken in the week before");
  expect(weekCompareText(weekCompare({}, "2026-11-03"))).toBe("Nothing taken in the last two weeks");
});
