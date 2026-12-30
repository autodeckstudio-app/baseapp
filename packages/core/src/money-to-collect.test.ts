import { describe, expect, it } from "vitest";
import type { ServiceJob } from "./index.js";
import { daysSince, isPayLaterRequest, isToCollect, jobDuePaise, mayGoHomeUnpaid, paidByClub, toCollect } from "./money-to-collect.js";

const job = (over: Partial<ServiceJob> = {}): ServiceJob =>
  ({ id: "j1", status: "DELIVERED", paymentStatus: "unpaid", totalAmount: 100000, sealedAt: "2026-12-20T10:00:00.000Z", statusHistory: [], ...over }) as ServiceJob;

describe("money to collect", () => {
  it("a free Club wash has nothing to take until it is closed; extra work beside it is paid as usual", () => {
    const wash = { status: "READY_FOR_DELIVERY", membershipWashUsed: true, totalAmount: 0 } as const;
    expect([paidByClub(job(wash)), paidByClub(job({ status: "READY_FOR_DELIVERY", totalAmount: 0 }), { membershipWashUsed: true })]).toEqual([true, true]);
    expect([paidByClub(job({ ...wash, paymentStatus: "paid" })), paidByClub(job({ ...wash, totalAmount: 45000 })), paidByClub(job({ totalAmount: 0 })), paidByClub(job({ ...wash, status: "CANCELLED" }))]).toEqual([false, false, false, false]);
  });
  it("counts only what is still to pay", () => {
    expect(jobDuePaise(job())).toBe(100000);
    expect(jobDuePaise(job({ paymentStatus: "partial", offlineSettlement: { appliedPaise: 30000 } as NonNullable<ServiceJob["offlineSettlement"]> }))).toBe(70000);
    expect(jobDuePaise(job({ paymentStatus: "partial", combinedSettlement: { advanceCapturedPaise: 20000 } as NonNullable<ServiceJob["combinedSettlement"]> }))).toBe(80000);
    expect(jobDuePaise(job({ paymentStatus: "paid" }))).toBe(0);
    expect(jobDuePaise(job({ status: "CANCELLED" }))).toBe(0);
    expect(jobDuePaise(job({ totalAmount: 0 }))).toBe(0);
  });
  it("a car goes home unpaid only on a yes from the office", () => {
    const ready = job({ status: "READY_FOR_DELIVERY" });
    expect(mayGoHomeUnpaid(ready)).toBe(false);
    expect(mayGoHomeUnpaid({ ...ready, payLater: { at: "2026-12-20T10:00:00.000Z", by: "owner", note: null } })).toBe(true);
    expect(isToCollect(ready)).toBe(false);
    expect(isToCollect(job())).toBe(true);
  });
  it("one line per car visit, longest waiting first, with the total", () => {
    const list = toCollect([
      job({ id: "new", sealedAt: "2026-12-22T10:00:00.000Z" }),
      job({ id: "a", visitId: "v", totalAmount: 50000 }),
      job({ id: "b", visitId: "v", totalAmount: 25000 }),
      job({ id: "paid", paymentStatus: "paid" }),
    ]);
    expect(list.entries.map((e) => [e.key, e.duePaise, e.jobs.length])).toEqual([["v", 75000, 2], ["new", 100000, 1]]);
    expect([list.count, list.totalPaise]).toEqual([2, 175000]);
  });
  it("counts days by the Indian calendar", () => {
    expect(daysSince("2026-12-22T18:00:00.000Z", Date.parse("2026-12-22T19:00:00.000Z"))).toBe(1);
    expect(daysSince("2026-12-22T19:00:00.000Z", Date.parse("2026-12-23T10:00:00.000Z"))).toBe(0);
  });
  it("knows a staff question about paying later", () => {
    expect(isPayLaterRequest({ targetType: "job", reason: "Pay later: Friday" })).toBe(true);
    expect(isPayLaterRequest({ targetType: "job", reason: "Give 10% off" })).toBe(false);
  });
});
