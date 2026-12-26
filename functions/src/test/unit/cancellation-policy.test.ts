import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { BOOKING_RULES as R, PAY_AT_STUDIO_GROUPS, REFUND_START_WORKING_DAYS, changeLine, isBiggerService } from "@autodeck/core";

// The numbers themselves are tested in packages/core (booking-rule-set, cancel-charge). Here: every path uses them.
describe("cancellation policy", () => {
  it("the bigger list is the pay-at-studio list, one config", () => {
    expect(PAY_AT_STUDIO_GROUPS.length).toBeGreaterThan(0);
    expect(isBiggerService(undefined)).toBe(false);
  });
  it("round 5: customer cancel uses the shared path with a real refund, later days only, same fee policy", () => {
    const src = readFileSync(`${__dirname}/../../functions/booking/cancelBooking.ts`, "utf8");
    const run = readFileSync(`${__dirname}/../../functions/booking/adminCancelBooking.ts`, "utf8");
    expect(src).toContain('runCancel(user, { bookingId: data.bookingId, reason: data.reason, feeAction: "charge" }, "customer")');
    expect(src).toContain("RAZORPAY_KEY_SECRET");
    expect(run).toContain("cancelTerms(");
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
    for (const kind of ["washing", "ppf"]) expect(terms).toContain(changeLine(kind, R).replaceAll("₹", "&#8377;"));
    // The only time promise is the owner-approved refund start (rule D, refund-policy.ts, 13 Dec 2026).
    expect(terms.split("working days").length - 1).toBe(1);
    expect(terms).toContain(`within ${REFUND_START_WORKING_DAYS} working days of approval`);
    expect(terms).not.toContain("\u2014");
  });
});
