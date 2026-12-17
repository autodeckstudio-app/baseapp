import { describe, expect, it } from "vitest";
import { cashDifference } from "./DailyCloseView";

describe("day close cash difference", () => {
  it("says matches, more or short", () => {
    expect(cashDifference(0)).toEqual({ text: "Matches", ok: true });
    expect(cashDifference(10000).text).toBe("₹100 more");
    expect(cashDifference(-25000).text).toBe("₹250 short");
  });
});
