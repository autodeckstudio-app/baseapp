import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { cancellationTerms, cancellationLine, isBiggerService, CANCEL_SHORT, CANCEL_BIGGER, PAY_AT_STUDIO_GROUPS, REFUND_START_WORKING_DAYS } from "@autodeck/core";

const H = 3_600_000;
const at = (category: string, hoursBefore: number, total = 500_000) => cancellationTerms({ category, totalPaise: total, scheduledAtMs: 1_000 * H + hoursBefore * H, nowMs: 1_000 * H });

describe("cancellation policy", () => {
  it("constants", () => { expect(CANCEL_SHORT).toEqual({ freeUntilHours: 4, feePaise: 10000 }); expect(CANCEL_BIGGER).toEqual({ freeUntilHours: 24, feePercent: 20 }); });
  it("short jobs: free to 4 h before, ₹100 inside", () => {
    expect(at("washing", 5)).toMatchObject({ free: true, feePaise: 0, bigger: false });
    expect(at("washing", 4)).toMatchObject({ free: true, feePaise: 0 });
    expect(at("washing", 3.9)).toMatchObject({ free: false, feePaise: 10000 });
  });
  it("bigger services: free to 24 h before, 20% of the total inside", () => {
    expect(at("ceramic", 25)).toMatchObject({ free: true, feePaise: 0, bigger: true });
    expect(at("ceramic", 23, 500_000)).toMatchObject({ free: false, feePaise: 100_000 });
    expect(at("ceramic", 1, 12_345)).toMatchObject({ feePaise: Math.round(12_345 * 0.2) });
  });
  it("the bigger list is the pay-at-studio list, one config", () => {
    expect(PAY_AT_STUDIO_GROUPS.length).toBeGreaterThan(0);
    expect(isBiggerService(undefined)).toBe(false);
  });
  it("the customer line comes from the same numbers", () => {
    expect(cancellationLine("washing")).toContain("4 hours"); expect(cancellationLine("washing")).toContain("₹100");
    expect(cancellationLine("ceramic")).toContain("24 hours"); expect(cancellationLine("ceramic")).toContain("20%");
  });
  it("round 5: customer cancel uses the shared path with a real refund, later days only, same fee policy", () => {
    const src = readFileSync(`${__dirname}/../../functions/booking/cancelBooking.ts`, "utf8");
    const run = readFileSync(`${__dirname}/../../functions/booking/adminCancelBooking.ts`, "utf8");
    expect(src).toContain('runCancel(user, { bookingId: data.bookingId, reason: data.reason, feeAction: "charge" }, "customer")');
    expect(src).toContain("RAZORPAY_KEY_SECRET");
    expect(run).toContain("cancellationTerms(");
    expect(run).not.toContain("isCancellableDay"); expect(run).not.toContain("until the day before");
    // Provider refunds route through the outbox reservation (single refund
    // authority), inside the cancellation transaction; the callable itself
    // never submits to the provider.
    expect(run).toContain("planReserveInTx(tx, db, {");
    expect(run).not.toContain("getPaymentProvider().initiateRefund");
    expect(run).toContain("the booking is NOT cancelled");
    expect(src).toContain("Work on your car has already started");
  });
  it("the Terms page publishes the same numbers the app enforces", () => {
    // Dec 2026 (owner, audit follow-up): the public Terms page states the cancellation bands.
    // It must use the config numbers exactly, so a policy change here fails until the page follows.
    const terms = readFileSync(`${__dirname}/../../../../apps/site/src/data/redesign/terms.html`, "utf8");
    expect(terms).not.toContain("please contact AutoDeck before confirming your booking");
    expect(terms).toContain(`free until ${CANCEL_SHORT.freeUntilHours} hours before`);
    expect(terms).toContain(`&#8377;${CANCEL_SHORT.feePaise / 100} fee`);
    expect(terms).toContain(`free until ${CANCEL_BIGGER.freeUntilHours} hours before`);
    expect(terms).toContain(`${CANCEL_BIGGER.feePercent}% of the service total`);
    // The only time promise is the owner-approved refund start (rule D, refund-policy.ts, 13 Dec 2026).
    expect(terms.split("working days").length - 1).toBe(1);
    expect(terms).toContain(`within ${REFUND_START_WORKING_DAYS} working days of approval`);
    expect(terms).not.toContain("\u2014");
  });
});
