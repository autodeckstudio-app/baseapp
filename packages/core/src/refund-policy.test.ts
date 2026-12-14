import { describe, expect, it } from "vitest";
import { canGiveSecondApproval, needsSecondApproval, secondApprovalBasisPaise, noShowRetainedPaise, refundStartDeadline, refundStartOverdue, SECOND_APPROVAL_ABOVE_PAISE } from "./refund-policy.js";

describe("refund policy (rules A to E)", () => {
  it("A: keeps 20% of the service price on a no-show", () => {
    expect(noShowRetainedPaise(60_000)).toBe(12_000);
    expect(noShowRetainedPaise(1_200_000)).toBe(240_000);
    expect(noShowRetainedPaise(333)).toBe(67);
    expect(noShowRetainedPaise(0)).toBe(0);
    expect(noShowRetainedPaise(-5)).toBe(0);
    expect(noShowRetainedPaise(10.5)).toBe(0);
  });
  it("C: only person-made refunds above Rs 5,000 need a second admin", () => {
    expect(SECOND_APPROVAL_ABOVE_PAISE).toBe(500_000);
    expect(needsSecondApproval(500_000, "admin-1")).toBe(false);
    expect(needsSecondApproval(500_001, "admin-1")).toBe(true);
    expect(needsSecondApproval(900_000, "system")).toBe(false);
  });
  it("C: a split visit is checked on the booking's total return, never below the request", () => {
    // Rs 6,000 returned as Rs 1,200 + Rs 4,800: neither share is above Rs 5,000, the visit is.
    expect(secondApprovalBasisPaise(480_000, 600_000)).toBe(600_000);
    expect(needsSecondApproval(secondApprovalBasisPaise(480_000, 600_000), "admin-1")).toBe(true);
    expect(needsSecondApproval(secondApprovalBasisPaise(120_000, 600_000), "admin-1")).toBe(true);
    expect(needsSecondApproval(secondApprovalBasisPaise(400_000, 500_000), "admin-1")).toBe(false);
    expect(secondApprovalBasisPaise(700_000, 100_000)).toBe(700_000);
    expect(secondApprovalBasisPaise(300_000, null)).toBe(300_000);
    expect(secondApprovalBasisPaise(300_000, undefined)).toBe(300_000);
    expect(secondApprovalBasisPaise(300_000, Number.NaN)).toBe(300_000);
  });
  it("C: the second admin is a different person", () => {
    expect(canGiveSecondApproval("a", "b")).toBe(true);
    expect(canGiveSecondApproval("a", "a")).toBe(false);
    expect(canGiveSecondApproval("a", "")).toBe(false);
    expect(canGiveSecondApproval("a", "system")).toBe(false);
  });
  it("D: two working days, Monday to Friday in IST", () => {
    // Thursday 10:00 IST -> end of Monday IST.
    expect(refundStartDeadline("2026-12-10T04:30:00.000Z")).toBe("2026-12-14T18:29:59.999Z");
    // Monday 23:00 IST -> end of Wednesday IST.
    expect(refundStartDeadline("2026-12-14T17:30:00.000Z")).toBe("2026-12-16T18:29:59.999Z");
    // Saturday -> end of Tuesday.
    expect(refundStartDeadline("2026-12-12T06:00:00.000Z")).toBe("2026-12-15T18:29:59.999Z");
    expect(refundStartOverdue("2026-12-10T04:30:00.000Z", "2026-12-14T18:00:00.000Z")).toBe(false);
    expect(refundStartOverdue("2026-12-10T04:30:00.000Z", "2026-12-14T18:31:00.000Z")).toBe(true);
  });
});
