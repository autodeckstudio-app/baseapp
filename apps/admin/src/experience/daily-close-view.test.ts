import { describe, expect, it } from "vitest";
import { cashDifference, cashWorking } from "./DailyCloseView";

describe("day close cash difference", () => {
  it("says matches, more or short", () => {
    expect(cashDifference(0)).toEqual({ text: "Matches", ok: true });
    expect(cashDifference(10000).text).toBe("₹100 more");
    expect(cashDifference(-25000).text).toBe("₹250 short");
  });
});

describe("how the expected cash was worked out", () => {
  it("names cash spent and cash refunded, and stays quiet when nothing was taken off", () => {
    expect(cashWorking({ cashPaise: 500000, cashExpensesPaise: 0 })).toBe("");
    expect(cashWorking({ cashPaise: 500000, cashExpensesPaise: 0, cashRefundsPaidPaise: 100000 })).toBe(" (cash taken ₹5,000, less ₹1,000 refunded)");
    expect(cashWorking({ cashPaise: 500000, cashExpensesPaise: 20000, cashRefundsPaidPaise: 100000 })).toBe(" (cash taken ₹5,000, less ₹200 spent and ₹1,000 refunded)");
  });
});
