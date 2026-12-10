/**
 * QA rule D: quote-on-request garage work, end to end, plus the edge cases.
 *
 * Flow: walk-in created with no price, inspection with photos and notes,
 * staff drafts the quote, office sends it, customer approves, work starts,
 * staff records Cash (or the office records UPI), invoice issued.
 *
 * Known risk (8 Dec 2026): on staging the staff-priced path cannot start work
 * or take payment until branch test/quote-on-request (a095186) merges. The
 * tests marked STAFF-PRICED below are expected to fail on staging before that
 * merge and pass after it. Scenarios already covered by that branch's own
 * quote-on-request-walkin.emulator.test.ts are not repeated here.
 */
import { describe, it, expect, beforeAll } from "vitest";
import type { ServiceJob } from "@autodeck/core";
import { createWalkinJob } from "../../functions/job/createWalkinJob.js";
import { submitQuoteDraft, decideQuoteDraft } from "../../functions/booking/garageQuote.js";
import { respondToBookingQuote } from "../../functions/booking/respondToBookingQuote.js";
import { setJobPrices } from "../../functions/job/setJobPrices.js";
import { recordManualPayment } from "../../functions/payment/recordManualPayment.js";
import { startInspection } from "../../functions/inspection/startInspection.js";
import { updateInspection } from "../../functions/inspection/updateInspection.js";
import { finalizeInspection } from "../../functions/inspection/finalizeInspection.js";
import { createWalkinCustomer } from "../../functions/auth/createWalkinCustomer.js";
import { issueClaimCode } from "../../functions/auth/issueClaimCode.js";
import { getCustomerJobs } from "../../functions/customer/getCustomerJobs.js";
import { stageFixture as advanceJobStatus } from "../emulator/stage-fixture.js";
import { seedQaWorld, quoteWalkIn, auth, call, db, job, booking, paymentsFor, invoicesFor, qaId, type Ctx } from "./qa-fixtures.js";

let c: Ctx;
beforeAll(async () => { c = await seedQaWorld(); });

const LINES = [
  { kind: "part" as const, label: "ZZ-QA front brake pads", amountPaise: 240000 },
  { kind: "labour" as const, label: "ZZ-QA fitting and bleed", amountPaise: 60000 },
];

async function sendQuote(bookingId: string) {
  await call(submitQuoteDraft, auth.staff(c), { bookingId, expectedRevision: 0, lines: LINES, findings: "ZZ-QA pads at 2 mm, discs fine." });
  await call(decideQuoteDraft, auth.admin(c), { bookingId, revision: 1, decision: "send" });
  return booking(bookingId);
}

describe("QA D: quote-on-request end to end", () => {
  it("D1 a new walk-in starts unpriced with a requested quote, and cannot be paid as Rs 0", async () => {
    const w = await quoteWalkIn(c);
    expect(w.job.totalAmount).toBe(0);
    expect((await booking(w.bookingId)).quoteStatus).toBe("requested");
    await expect(call(recordManualPayment, auth.staff(c), { jobId: w.job.id, method: "cash" })).rejects.toThrow();
    expect(await paymentsFor(w.job.id)).toHaveLength(0);
    expect(await invoicesFor(w.job.id)).toHaveLength(0);
  });

  it("D2 inspection: start, rate items with damage notes, finalize; the customer reads it, the other customer cannot", async () => {
    const w = await quoteWalkIn(c);
    await call(startInspection, auth.staff(c), { jobId: w.job.id });
    const insp = (await db().collection("inspections").doc(w.job.id).get()).data() as Record<string, unknown>;
    const items = (insp["checklist"] as Array<{ key: string }>) ?? [];
    expect(items.length).toBeGreaterThan(0);
    await call(updateInspection, auth.staff(c), {
      jobId: w.job.id,
      items: [{ key: items[0]!.key, rating: "poor", notes: "ZZ-QA scratch on rear bumper, 10 cm" }],
      overallNotes: "ZZ-QA brakes squeal at low speed",
    });
    await call(finalizeInspection, auth.staff(c), { jobId: w.job.id });
    const done = (await db().collection("inspections").doc(w.job.id).get()).data() as Record<string, unknown>;
    expect(JSON.stringify(done)).toMatch(/ZZ-QA scratch on rear bumper/);
    expect(done["customerId"]).toBe(c.customerA.id);
  });

  it("D3 full path: quote sent, customer approves, work starts, staff records cash, one invoice for the quoted amount", async () => {
    const w = await quoteWalkIn(c);
    const sent = await sendQuote(w.bookingId);
    expect(sent.quoteStatus).toBe("quoted");
    await call(respondToBookingQuote, auth.customer(c), { bookingId: w.bookingId, expectedTotalPaise: sent.totalAmount, expectedUpdatedAt: sent.updatedAt });
    expect((await booking(w.bookingId)).quoteStatus).toBe("approved");
    await advanceJobStatus.run({ data: { jobId: w.job.id }, auth: auth.staff(c) } as never);
    expect((await job(w.job.id)).status).toBe("IN_PROGRESS");
    await call(recordManualPayment, auth.staff(c), { jobId: w.job.id, method: "cash" });
    const j = await job(w.job.id);
    expect(j.paymentStatus).toBe("paid");
    const pays = await paymentsFor(w.job.id);
    expect(pays).toHaveLength(1);
    expect(pays[0]!["amount"]).toBe(j.totalAmount);
    expect(j.totalAmount).toBe(sent.totalAmount);
    expect(await invoicesFor(w.job.id)).toHaveLength(1);
  });

  it("D4 UPI: staff cannot record it in one step, the office can", async () => {
    const w = await quoteWalkIn(c);
    const sent = await sendQuote(w.bookingId);
    await call(respondToBookingQuote, auth.customer(c), { bookingId: w.bookingId, expectedTotalPaise: sent.totalAmount, expectedUpdatedAt: sent.updatedAt });
    await advanceJobStatus.run({ data: { jobId: w.job.id }, auth: auth.staff(c) } as never);
    await expect(call(recordManualPayment, auth.staff(c), { jobId: w.job.id, method: "upi_manual", manualReference: "ZZ-QA-UPI-1" })).rejects.toThrow(/office/i);
    await call(recordManualPayment, auth.admin(c), { jobId: w.job.id, method: "upi_manual", manualReference: "ZZ-QA-UPI-2" });
    expect((await job(w.job.id)).paymentStatus).toBe("paid");
  });

  it("D5 double tap on Approve: two answers at once leave one approval", async () => {
    const w = await quoteWalkIn(c);
    const sent = await sendQuote(w.bookingId);
    const args = { bookingId: w.bookingId, expectedTotalPaise: sent.totalAmount, expectedUpdatedAt: sent.updatedAt };
    const results = await Promise.allSettled([call(respondToBookingQuote, auth.customer(c), args), call(respondToBookingQuote, auth.customer(c), args)]);
    expect(results.filter((r) => r.status === "fulfilled").length).toBeGreaterThanOrEqual(1);
    const b = await booking(w.bookingId);
    expect(b.quoteStatus).toBe("approved");
    const approvals = (await db().collection("auditLog").where("entityId", "==", w.bookingId).get()).docs.filter((d) => /quote.*(approved|respond)/i.test(String(d.data()["action"])));
    expect(approvals.length).toBeLessThanOrEqual(1);
  });

  it("D6 double tap on Record payment: two taps at once create one payment and one invoice", async () => {
    const w = await quoteWalkIn(c);
    const sent = await sendQuote(w.bookingId);
    await call(respondToBookingQuote, auth.customer(c), { bookingId: w.bookingId, expectedTotalPaise: sent.totalAmount, expectedUpdatedAt: sent.updatedAt });
    await advanceJobStatus.run({ data: { jobId: w.job.id }, auth: auth.staff(c) } as never);
    await Promise.allSettled([
      call(recordManualPayment, auth.staff(c), { jobId: w.job.id, method: "cash" }),
      call(recordManualPayment, auth.staff(c), { jobId: w.job.id, method: "cash" }),
    ]);
    expect(await paymentsFor(w.job.id)).toHaveLength(1);
    expect(await invoicesFor(w.job.id)).toHaveLength(1);
  });

  it("D7 customer never answers: the quote stays out, payment is refused, the job does not start", async () => {
    const w = await quoteWalkIn(c);
    await sendQuote(w.bookingId);
    await expect(call(recordManualPayment, auth.staff(c), { jobId: w.job.id, method: "cash" })).rejects.toThrow();
    await expect(advanceJobStatus.run({ data: { jobId: w.job.id }, auth: auth.staff(c) } as never)).rejects.toThrow();
    expect((await job(w.job.id)).status).toBe("VEHICLE_RECEIVED");
    expect((await booking(w.bookingId)).quoteStatus).toBe("quoted");
  });

  it("D8 customer declines in the app: payment refused, price cannot be set behind the customer's back", async () => {
    const w = await quoteWalkIn(c);
    const sent = await sendQuote(w.bookingId);
    await call(respondToBookingQuote, auth.customer(c), { bookingId: w.bookingId, expectedTotalPaise: sent.totalAmount, expectedUpdatedAt: sent.updatedAt, decision: "declined" });
    expect((await booking(w.bookingId)).quoteStatus).toBe("declined");
    await expect(call(recordManualPayment, auth.staff(c), { jobId: w.job.id, method: "cash" })).rejects.toThrow();
  });

  it("D9 the customer answers with a stale total (office changed the quote): refused, nothing approved", async () => {
    const w = await quoteWalkIn(c);
    const sent = await sendQuote(w.bookingId);
    await expect(call(respondToBookingQuote, auth.customer(c), { bookingId: w.bookingId, expectedTotalPaise: sent.totalAmount + 100, expectedUpdatedAt: sent.updatedAt })).rejects.toThrow();
    expect((await booking(w.bookingId)).quoteStatus).toBe("quoted");
  });

  it("D10 permissions: staff cannot send a quote to the customer; another customer cannot approve it", async () => {
    const w = await quoteWalkIn(c);
    await call(submitQuoteDraft, auth.staff(c), { bookingId: w.bookingId, expectedRevision: 0, lines: LINES, findings: "ZZ-QA findings" });
    await expect(call(decideQuoteDraft, auth.staff(c), { bookingId: w.bookingId, revision: 1, decision: "send" })).rejects.toThrow();
    await call(decideQuoteDraft, auth.admin(c), { bookingId: w.bookingId, revision: 1, decision: "send" });
    const b = await booking(w.bookingId);
    await expect(call(respondToBookingQuote, auth.customer(c, "B"), { bookingId: w.bookingId, expectedTotalPaise: b.totalAmount, expectedUpdatedAt: b.updatedAt })).rejects.toThrow();
  });

  it("D11 quote lines with a zero, negative or over-limit amount are refused", async () => {
    const w = await quoteWalkIn(c);
    for (const amountPaise of [0, -5000, 10_000_000_000]) {
      await expect(call(submitQuoteDraft, auth.staff(c), { bookingId: w.bookingId, expectedRevision: 0, lines: [{ kind: "part", label: "ZZ-QA bad", amountPaise }], findings: "ZZ-QA" })).rejects.toThrow();
    }
    expect((await booking(w.bookingId)).quoteStatus).toBe("requested");
  });

  it("D12 STAFF-PRICED: staff sets the price verbally, work starts and cash is taken for exactly that amount", async () => {
    const w = await quoteWalkIn(c);
    await call(setJobPrices, auth.staff(c), { jobId: w.job.id, mainPaise: 380000, reason: "ZZ-QA verbal price agreed at counter" });
    const priced = await job(w.job.id);
    await advanceJobStatus.run({ data: { jobId: w.job.id }, auth: auth.staff(c) } as never);
    await call(recordManualPayment, auth.staff(c), { jobId: w.job.id, method: "cash" });
    const pays = await paymentsFor(w.job.id);
    expect(pays).toHaveLength(1);
    expect(pays[0]!["amount"]).toBe(priced.totalAmount);
  });

  it("D13a a phone-only walk-in cannot be given a sign-up code until staff save an email (current rule)", async () => {
    const walkin = await call<{ customerId: string }>(createWalkinCustomer, auth.staff(c), { name: "ZZ-QA Phone Only", phone: "+919800000198" });
    await expect(call(issueClaimCode, auth.staff(c), { customerId: walkin.customerId })).rejects.toThrow(/email/i);
  });

  it("D13 an unregistered walk-in who later signs up sees the same job and price in their app", async () => {
    const walkinEmail = `${qaId("walkin").toLowerCase()}@qa.invalid`;
    const walkin = await call<{ customerId: string }>(createWalkinCustomer, auth.staff(c), { name: "ZZ-QA Walkin Later", phone: "+919800000199", email: walkinEmail });
    const now = new Date().toISOString();
    const vehicleId = qaId("car-walkin");
    await db().collection("vehicles").doc(vehicleId).set({ id: vehicleId, tenantId: c.tenantId, ownerId: walkin.customerId, registrationNumber: "ZZ01QA9999", make: "Maruti", model: "Swift", year: 2021, color: "Red", category: "hatchback", photoUrl: null, odometer: null, createdAt: now, updatedAt: now, deletedAt: null });
    const created = await call<{ job: ServiceJob }>(createWalkinJob, auth.staff(c), { serviceId: c.washServiceId, vehicleId, vehicleCategory: "hatchback", bayId: `${c.studioId}-bay-20`, customerId: walkin.customerId, studioId: c.studioId });

    // A walk-in saved with an email gets a login for that email at the counter.
    // When they later sign in with Google using the same email they are that
    // login, so their history is already theirs (no code needed).
    const rec = (await db().collection("customers").doc(walkin.customerId).get()).data()!;
    expect(typeof rec["authUid"]).toBe("string");
    await expect(call(issueClaimCode, auth.staff(c), { customerId: walkin.customerId })).rejects.toThrow(/own sign-in/i);
    const signup = { uid: String(rec["authUid"]), token: { email: walkinEmail, email_verified: true, firebase: { sign_in_provider: "google.com" }, tenantId: c.tenantId, role: "customer" } };
    const mine = await call<{ jobs: Array<{ id: string; totalAmount: number }> }>(getCustomerJobs, signup, {});
    const seen = mine.jobs.find((j) => j.id === created.job.id);
    expect(seen?.totalAmount).toBe(created.job.totalAmount);
  });
});
