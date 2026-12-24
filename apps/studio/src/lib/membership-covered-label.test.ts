import { describe, expect, it } from "vitest";
import { membershipCoveredLabel } from "./membership-covered-label";
describe("membershipCoveredLabel", () => {
  it("settled covered visit", () => {
    expect(membershipCoveredLabel({ settlementKind: "membership_covered" })).toBe("Covered by Club");
  });
  it("covered, not yet settled", () => {
    expect(membershipCoveredLabel({ membershipWashUsed: true, totalAmount: 0 })).toBe("Covered by Club, not closed yet");
  });
  it("ordinary jobs get no label", () => {
    expect(membershipCoveredLabel({ membershipWashUsed: false, totalAmount: 0 })).toBeNull();
    expect(membershipCoveredLabel({ membershipWashUsed: true, totalAmount: 100 })).toBeNull();
    expect(membershipCoveredLabel({})).toBeNull();
  });
});

it("does not label payable additional work as covered",()=>{expect(membershipCoveredLabel({settlementKind:"membership_covered",membershipWashUsed:true,totalAmount:5000})).toBeNull()});
