import { describe, expect, it, vi } from "vitest";
vi.mock("../lib/firebase", () => ({ db: {}, functions: {} }));
import { cashDifference } from "./CloseDayPanel";

describe("day close cash difference", () => {
  it("says matches, more or short", () => {
    expect(cashDifference(0)).toEqual({ text: "Matches", ok: true });
    expect(cashDifference(10000).text).toBe("₹100 more");
    expect(cashDifference(-25000).text).toBe("₹250 short");
  });
});
