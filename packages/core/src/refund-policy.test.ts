import { describe, expect, it } from "vitest";
import { canGiveSecondApproval, needsSecondApproval, noShowRetainedPaise, refundStartDeadline, refundStartOverdue, SECOND_APPROVAL_ABOVE_PAISE } from "./refund-policy.js";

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
