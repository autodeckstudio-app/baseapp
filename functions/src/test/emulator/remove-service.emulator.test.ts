import { describe, expect, it, vi } from "vitest";
import { getFirestore } from "firebase-admin/firestore";
import { BOOKING_RULES, roundedCombinedCheckoutAmounts, type Booking, type ServiceJob } from "@autodeck/core";
import { MockPaymentProvider } from "../../lib/mock-payment-provider.js";

const h = vi.hoisted(() => ({ provider: null as unknown }));
vi.mock("../../lib/combined-booking.js", async (orig) => ({ ...(await orig<object>()), combinedCheckoutEnabled: () => true, combinedWashCheckoutEnabled: () => true }));
vi.mock("../../lib/advance-payment.js", async (orig) => ({ ...(await orig<object>()), advancePaymentEnabled: () => true }));
vi.mock("../../lib/razorpay-provider.js", () => ({ getPaymentProvider: () => h.provider }));

import { createApproval } from "../../functions/approval/createApproval.js";
import { respondToApproval } from "../../functions/approval/respondToApproval.js";
import { adminCancelBooking } from "../../functions/booking/adminCancelBooking.js";
import { cancelBooking } from "../../functions/booking/cancelBooking.js";
import { createBooking } from "../../functions/booking/createBooking.js";
import { approveServiceRefund, removeBookingService } from "../../functions/booking/removeBookingService.js";
import { rescheduleBooking } from "../../functions/booking/rescheduleBooking.js";
import { cancelStartedJob } from "../../functions/job/cancelStartedJob.js";
import { settleMembershipCoveredJob } from "../../functions/job/settleMembershipCoveredJob.js";
import { getOfficeQueue } from "../../functions/office/getOfficeQueue.js";
import { approveCombinedReturn, getCombinedReturnReview } from "../../functions/payment/combinedReturnReview.js";
import { decideRefundRequest } from "../../functions/payment/decideRefundRequest.js";
import { initiatePayment } from "../../functions/payment/initiatePayment.js";
import { processProviderEvent } from "../../lib/razorpay-webhook.js";
import { runRefundOutbox } from "../../lib/refund-outbox.js";

h.provider = new MockPaymentProvider();
const db = getFirestore();
let n = 0;
const doc = async <T,>(col: string, id: string) => (await db.collection(col).doc(id).get()).data() as T;
const day = (from: number) => new Date(Date.now() + from * 86_400_000).toISOString().slice(0, 10);
const SERVICES = {
  ceramic: { name: "Ceramic Coat", category: "ceramic", basePrice: 2_000_000, estimatedDurationMinutes: 360, requiredBayType: "protection" },
  wash: { name: "Regular Wash", category: "washing", basePrice: 60_000, estimatedDurationMinutes: 45, requiredBayType: "wash", standaloneExteriorWash: true, membershipWashEligible: true },
  glass: { name: "Glass Polish", category: "washing", basePrice: 150_000, estimatedDurationMinutes: 90, requiredBayType: "protection" },
  film: { name: "Fixture Film", category: "ppf", basePrice: 4_000_000, estimatedDurationMinutes: 480, requiredBayType: "protection", vehicleCategoryPricing: [{ vehicleCategory: "suv", additionalPricePaise: 1_000_000, additionalMinutes: 0 }] },
  seats: { name: "Seat Clean", category: "washing", basePrice: 100_000, estimatedDurationMinutes: 60, requiredBayType: "protection" },
};
type Key = keyof typeof SERVICES;

async function book(keys: Key[], choice: "advance20" | "full", o: { club?: boolean } = {}) {
  const id = `off-${Date.now()}-${++n}`, studioId = `s-${id}`, customerId = `c-${id}`, uid = `u-${id}`, vehicleId = `v-${id}`, sid = (k: Key) => `${k}-${id}`;
  await db.collection("customers").doc(customerId).set({ id: customerId, authUid: uid, tenantId: id, name: "Fixture", deletedAt: null });
  await db.collection("vehicles").doc(vehicleId).set({ id: vehicleId, tenantId: id, ownerId: customerId, registrationNumber: "SYNTHETIC", make: "Fixture", model: "Fixture", year: 2026, color: "White", photoUrl: null });
  for (const [k, s] of Object.entries(SERVICES)) await db.collection("services").doc(sid(k as Key)).set({ id: sid(k as Key), tenantId: id, active: true, vehicleCategoryPricing: [], priceOnRequest: false, ...s });
  await db.collection("studioConfig").doc(studioId).set({ studioId, tenantId: id, name: "Fixture", timezone: "Asia/Kolkata", currency: "INR", taxRatePercent: 0, taxDescription: "", holidays: [], bookingRules: BOOKING_RULES,
    bays: [{ id: `w-${id}`, active: true, bayType: "wash" }, { id: `p-${id}`, active: true, bayType: "protection" }], operatingHours: Array.from({ length: 7 }, (_, dayOfWeek) => ({ dayOfWeek, open: "09:00", close: "21:00", closed: false })) });
  if (o.club) await db.collection("memberships").doc(`m-${id}`).set({ id: `m-${id}`, tenantId: id, customerId, status: "active", startDate: "2020-01-01", endDate: "2099-12-01", washesTotal: 4, washesUsed: 0, discountPercent: 0, pickupsTotal: 0, pickupsUsed: 0 });
  const [main, ...extras] = keys as [Key, ...Key[]];
  const total = keys.reduce((s, k) => s + (o.club && k === "wash" ? 0 : SERVICES[k].basePrice), 0), cp = roundedCombinedCheckoutAmounts(total, choice);
  const auth = { uid, token: { role: "customer", tenantId: id, studioId: null } }, admin = { uid: `admin-${id}`, token: { role: "admin", tenantId: id, studioId: null } };
  const made = await createBooking.run({ auth, data: { serviceId: sid(main), extraServiceIds: extras.map(sid), studioId, vehicleId, vehicleCategory: "sedan", scheduledDate: day(5), scheduledTime: "10:00", idempotencyKey: `i-${id}`, payMode: choice === "full" ? "online" : "studio", ...(o.club ? { membershipId: `m-${id}` } : {}), combinedReview: { version: 3, paymentChoice: choice, expectedTotalPaise: cp.totalPaise, expectedPayNowPaise: cp.payNowPaise } } } as never) as unknown as { booking: Booking };
  const bookingId = made.booking.id, jobId = (await db.collection("jobs").where("bookingId", "==", bookingId).get()).docs[0]!.id;
  const x = { id, auth, admin, sid, bookingId, jobId, cp, studioId, b: () => doc<Booking>("bookings", bookingId), j: () => doc<ServiceJob>("jobs", jobId) };
  if (choice === "advance20") {
    const now = new Date().toISOString();
    await db.collection("bookings").doc(bookingId).update({ advancePaymentId: `adv-${id}` });
    await db.collection("payments").doc(`adv-${id}`).set({ id: `adv-${id}`, tenantId: id, studioId, customerId, bookingId, jobId: null, targetType: "booking", method: "razorpay_payment_link", status: "pending", amount: cp.payNowPaise, currency: "INR", razorpayPaymentLinkId: `link-adv-${id}`, razorpayOrderId: `order-adv-${id}`, createdAt: now, updatedAt: now });
    await capture(`adv-${id}`);
  } else await capture(await payOnline(x));
  expect((await x.b()).status).toBe("CONFIRMED");
  return x;
}
type Fixture = { auth: object; jobId: string };
async function payOnline(x: Fixture): Promise<string> {
  const { paymentId } = await initiatePayment.run({ auth: x.auth, data: { jobId: x.jobId, method: "cash" } } as never) as unknown as { paymentId: string };
  await db.collection("payments").doc(paymentId).update({ method: "razorpay_payment_link", razorpayPaymentLinkId: `link-${paymentId}`, razorpayOrderId: `order-${paymentId}` });
  return paymentId;
}
async function capture(paymentId: string) {
  const p = await doc<{ amount: number }>("payments", paymentId);
  await processProviderEvent(db, { eventType: "payment.captured", providerEventId: `event-${paymentId}`, providerPaymentId: `cap-${paymentId}`, providerPaymentLinkId: `link-${paymentId}`, providerOrderId: `order-${paymentId}`, providerRefundId: null, providerPaymentEntityCurrency: "INR", amount: p.amount, currency: "INR" } as never);
}
type Answer = { feePaise: number; refundPaise: number; totalPaise: number; duePaise: number; removalId?: string; refundWaiting?: boolean };
const ask = (auth: object, x: { bookingId: string }, data: object) => removeBookingService.run({ auth, data: { bookingId: x.bookingId, ...data } } as never) as unknown as Promise<Answer>;
async function off(x: Awaited<ReturnType<typeof book>>, k: Key, by: "auth" | "admin" = "auth", o: object = {}) {
  const p = await ask(x[by], x, { serviceId: x.sid(k), preview: true, ...o });
  return ask(x[by], x, { serviceId: x.sid(k), expected: { feePaise: p.feePaise, refundPaise: p.refundPaise, totalPaise: p.totalPaise }, ...o });
}
const late = async (x: { bookingId: string; jobId: string }, hours: number) => {
  const scheduledAt = new Date(Date.now() + hours * 3_600_000).toISOString();
  await db.collection("bookings").doc(x.bookingId).update({ scheduledAt });
  await db.collection("jobs").doc(x.jobId).update({ scheduledAt });
};
const reservations = async (x: { bookingId: string }) => (await db.collection("bayReservations").where("bookingId", "==", x.bookingId).get()).docs.map((d) => d.data()).filter((r) => r["status"] === "active");
const invoices = async (x: { jobId: string }) => (await db.collection("invoices").where("jobId", "==", x.jobId).get()).docs.map((d) => d.data());
const approve = (x: { admin: object; bookingId: string }, removalId: string) => approveServiceRefund.run({ auth: x.admin, data: { bookingId: x.bookingId, removalId } } as never);
/** Large refunds get their second yes, then the provider reports every refund as sent. */
const settle = async (x: { admin: object; bookingId: string }) => {
  for (const r of (await db.collection("refundRequests").where("bookingId", "==", x.bookingId).get()).docs) {
    if (r.data()["status"] === "awaiting_second_approval") await decideRefundRequest.run({ auth: x.admin, data: { requestId: r.id, decision: "approve", note: "Checked with the customer" } } as never);
    else if (r.id.startsWith("rr_") && !["projected", "failed"].includes(r.data()["status"])) await runRefundOutbox(db, h.provider as MockPaymentProvider, { requestId: r.id });
  }
};

describe("taking one service off a paid booking", () => {
  it("small work comes off late for free; Office says yes and only then the money goes back", async () => {
    const x = await book(["ceramic", "seats"], "full");
    await late(x, 2);
    const before = await x.b(), r = await off(x, "seats");
    expect(r).toMatchObject({ feePaise: 0, refundPaise: 100_000, totalPaise: 2_000_000, duePaise: 0, refundWaiting: true });
    let b = await x.b(), j = await x.j();
    expect(b).toMatchObject({ status: "CONFIRMED", paymentStatus: "paid", totalAmount: 2_000_000, serviceRefundWaiting: true, durationMinutes: 360, cancelCategories: ["ceramic"] });
    expect(b.lines?.map((l) => l.name)).toEqual(["Ceramic Coat"]);
    expect(j).toMatchObject({ totalAmount: 2_000_000, paymentStatus: "paid", estimatedDurationMinutes: 360, combinedPayment: b.combinedPayment, priceBreakdown: b.priceBreakdown, estimatedEndAt: b.estimatedEndAt });
    expect(Date.parse(b.estimatedEndAt)).toBeLessThan(Date.parse(before.estimatedEndAt));
    expect((await invoices(x))[0]).toMatchObject({ total: 2_100_000, refundedPaise: 100_000, removedLines: [{ name: "Seat Clean", amountPaise: 100_000 }] });
    expect(await getOfficeQueue.run({ auth: x.admin, data: {} } as never)).toMatchObject({ serviceRefunds: 1 });
    expect((await db.collection("refundRequests").where("bookingId", "==", x.bookingId).get()).empty).toBe(true);
    await approve(x, r.removalId!); await settle(x);
    b = await x.b(); j = await x.j();
    expect(b).toMatchObject({ paymentStatus: "paid", serviceRefundWaiting: false, serviceRemovals: [{ status: "returned", refundPaise: 100_000 }] });
    expect(b.refundedPaise).toBeUndefined();
    expect(j.paymentStatus).toBe("paid");
    expect((await db.collection("payments").where("jobId", "==", x.jobId).get()).docs[0]!.data()).toMatchObject({ status: "partially_refunded", refundAmount: 100_000, invoiceReviewNeeded: false });
    await expect(off(x, "seats")).rejects.toThrow(/already off/);
    expect(await approve(x, r.removalId!)).toEqual({ success: true });
    expect((await db.collection("refundRequests").where("bookingId", "==", x.bookingId).get()).docs.filter((d) => d.id.startsWith("rr_"))).toHaveLength(1);
  });

  it("big work taken off late costs its 10%, and cancelling the rest later counts only what is left", async () => {
    const x = await book(["ceramic", "seats"], "full");
    await late(x, 10);
    const r = await off(x, "ceramic");
    expect(r).toMatchObject({ feePaise: 200_000, refundPaise: 1_800_000, totalPaise: 300_000 });
    const b = await x.b();
    expect(b).toMatchObject({ serviceId: x.sid("seats"), totalAmount: 300_000 });
    expect(b.priceBreakdown.addOns).toEqual([{ id: `late_fee:${x.sid("ceramic")}`, name: "Cancellation charge, Ceramic Coat", price: 200_000 }]);
    await approve(x, r.removalId!); await settle(x);
    await cancelBooking.run({ auth: x.auth, data: { bookingId: x.bookingId, reason: "Plans changed", customerContext: true } } as never);
    const review = await getCombinedReturnReview.run({ auth: x.admin, data: { bookingId: x.bookingId } } as never) as unknown as { reviewToken: string; plan: { paidPaise: number; feePaise: number; refundPaise: number } };
    expect(review.plan).toMatchObject({ paidPaise: 300_000, feePaise: 200_000, refundPaise: 100_000 });
    await approveCombinedReturn.run({ auth: x.admin, data: { bookingId: x.bookingId, reviewToken: review.reviewToken, approved: true } } as never); await settle(x);
    expect((await db.collection("payments").where("jobId", "==", x.jobId).get()).docs[0]!.data()).toMatchObject({ status: "partially_refunded", refundAmount: 1_900_000 });
  });

  it("an advance pays the smaller bill first: covered bill is settled with one invoice and the rest goes back", async () => {
    const x = await book(["ceramic", "seats"], "advance20");
    expect((await x.b()).paymentStatus).toBe("partial");
    const r = await off(x, "ceramic");
    expect(r).toMatchObject({ feePaise: 0, refundPaise: 320_000, totalPaise: 100_000, duePaise: 0 });
    expect(await x.b()).toMatchObject({ paymentStatus: "paid", combinedPayment: { heldAdvancePaise: 420_000, payNowPaise: 100_000, balancePaise: 0 } });
    expect(await x.j()).toMatchObject({ paymentStatus: "paid", combinedSettlement: { advanceCapturedPaise: 100_000, balanceDuePaise: 0 } });
    expect(await invoices(x)).toMatchObject([{ total: 100_000, paymentId: `adv-${x.id}` }]);
    await expect(payOnline(x)).rejects.toThrow();
    await approve(x, r.removalId!); await settle(x);
    expect(await doc("payments", `adv-${x.id}`)).toMatchObject({ refundAmount: 320_000 });
  });

  it("an advance smaller than the new bill stays whole and the balance shrinks; the balance can then be paid", async () => {
    const x = await book(["ceramic", "seats"], "advance20"), r = await off(x, "seats");
    expect(r).toMatchObject({ refundPaise: 0, totalPaise: 2_000_000, duePaise: 1_580_000, refundWaiting: false });
    expect(await x.j()).toMatchObject({ paymentStatus: "partial", combinedSettlement: { advanceCapturedPaise: 420_000, balanceDuePaise: 1_580_000 } });
    const balance = await payOnline(x);
    expect(await doc("payments", balance)).toMatchObject({ amount: 1_580_000 });
    await capture(balance);
    expect(await x.b()).toMatchObject({ paymentStatus: "paid", totalAmount: 2_000_000 });
    expect((await invoices(x))[0]).toMatchObject({ total: 2_000_000 });
  });

  it("two payments: the balance gives first, the advance last", async () => {
    const x = await book(["ceramic", "seats"], "advance20");
    await capture(await payOnline(x));
    const r = await off(x, "ceramic", "admin");
    expect(r).toMatchObject({ feePaise: 0, refundPaise: 2_000_000, refundWaiting: false });
    const entries = (await x.b()).serviceRemovals![0]!.entries;
    expect(entries.map((e) => e.returnPaise)).toEqual([1_680_000, 320_000]);
    await settle(x);
    expect((await x.b()).serviceRemovals![0]!.status).toBe("returned");
  });

  it("a free Club wash that comes off goes back to the plan; when only it stays, everything paid goes back and the team settles it", async () => {
    const x = await book(["wash", "seats"], "full", { club: true }), member = () => doc<{ washesUsed: number }>("memberships", `m-${x.id}`);
    expect((await member()).washesUsed).toBe(1);
    expect(await off(x, "wash")).toMatchObject({ refundPaise: 0, totalPaise: 100_000 });
    expect((await member()).washesUsed).toBe(0);
    expect(await x.b()).toMatchObject({ membershipId: null, membershipWashUsed: false, paymentStatus: "paid" });

    const y = await book(["wash", "seats"], "full", { club: true }), r = await off(y, "seats", "admin");
    expect(r).toMatchObject({ refundPaise: 100_000, totalPaise: 0 });
    await settle(y);
    expect((await invoices(y))[0]).toMatchObject({ status: "void" });
    expect(await y.b()).toMatchObject({ paymentStatus: "unpaid", membershipWashUsed: true });
    await settleMembershipCoveredJob.run({ auth: { uid: "staff", token: { role: "studio", tenantId: y.id, studioId: y.studioId } }, data: { jobId: y.jobId } } as never);
    expect(await y.b()).toMatchObject({ paymentStatus: "paid", settlementKind: "membership_covered" });
  });
});

describe("bays, times and who may do it", () => {
  it("a visit in two bays becomes a visit in one: it starts on time, the other bay is free, and it can still be moved", async () => {
    const x = await book(["wash", "glass", "seats"], "full");
    expect(await reservations(x)).toHaveLength(3);
    const before = await x.b();
    await off(x, "wash");
    const b = await x.b(), j = await x.j();
    expect(await reservations(x)).toHaveLength(0);
    expect(b).toMatchObject({ bayReservationIds: [], bayId: `p-${x.id}`, scheduledAt: before.scheduledAt, durationMinutes: 150 });
    expect(j).toMatchObject({ bayReservationIds: [], bayPlan: [], bayId: `p-${x.id}` });
    expect(Date.parse(b.estimatedEndAt) - Date.parse(b.scheduledAt)).toBe(150 * 60_000);
    await rescheduleBooking.run({ auth: x.auth, data: { bookingId: x.bookingId, newDate: day(7), newTime: "10:00", idempotencyKey: `mv-${x.id}` } } as never);
    expect((await x.b()).scheduledDate).toBe(day(7));
  });
  it("two bays stay when they are still needed, and the times move up", async () => {
    const x = await book(["wash", "glass", "seats"], "full"), before = await x.b();
    await off(x, "seats");
    const left = await reservations(x), b = await x.b();
    expect(left.map((r) => r["serviceId"]).sort()).toEqual([x.sid("glass"), x.sid("wash")].sort());
    expect([...(b.bayReservationIds ?? [])].sort()).toEqual(left.map((r) => r["id"]).sort());
    expect(Date.parse(b.estimatedEndAt)).toBeLessThan(Date.parse(before.estimatedEndAt));
  });
  it("when the earlier time in the bay is taken, the work that stays keeps its own time", async () => {
    const x = await book(["wash", "glass"], "full"), before = await x.b(), glass = (await reservations(x)).find((r) => r["serviceId"] === x.sid("glass"))!;
    // Another car leaves the protection bay just before this one's glass work starts.
    await db.collection("bayReservations").doc(`other-${x.id}`).set({ ...glass, id: `other-${x.id}`, bookingId: "other", startAt: before.scheduledAt, endAt: glass["startAt"], blockedUntil: glass["startAt"] });
    await off(x, "wash");
    expect(await reservations(x)).toEqual([glass]);
    expect(await x.b()).toMatchObject({ bayId: `p-${x.id}`, estimatedEndAt: glass["endAt"], bayReservationIds: [glass["id"]] });
  });
  it("an amount that changed, someone else's booking, the team, the last service and started work are all refused with nothing changed", async () => {
    const x = await book(["ceramic", "seats"], "full"), y = await book(["seats"], "full"), before = await x.b(), good = { feePaise: 0, refundPaise: 100_000, totalPaise: 2_000_000 }, serviceId = x.sid("seats");
    await expect(ask(x.auth, x, { serviceId })).rejects.toMatchObject({ code: "invalid-argument" });
    await expect(ask(x.auth, x, { serviceId, expected: { ...good, refundPaise: 1 } })).rejects.toMatchObject({ code: "aborted" });
    await expect(ask({ ...y.auth, token: { role: "customer", tenantId: x.id, studioId: null } }, x, { serviceId, expected: good })).rejects.toMatchObject({ code: expect.stringMatching(/permission-denied|not-found|failed-precondition/) });
    await expect(ask({ uid: "staff", token: { role: "studio", tenantId: x.id, studioId: x.studioId } }, x, { serviceId, expected: good })).rejects.toMatchObject({ code: "permission-denied" });
    await expect(ask(x.auth, x, { serviceId, expected: good, feeAction: "waive" })).rejects.toMatchObject({ code: "permission-denied" });
    await expect(ask(y.auth, y, { serviceId: y.sid("seats"), preview: true })).rejects.toThrow(/only one service/);
    await db.collection("jobs").doc(x.jobId).update({ status: "IN_PROGRESS" });
    await expect(ask(x.admin, x, { serviceId, preview: true })).rejects.toThrow(/Work has started/);
    expect(await x.b()).toEqual(before);
  });
  it("two taps at once take it off once", async () => {
    const x = await book(["ceramic", "seats"], "full"), expected = { feePaise: 0, refundPaise: 100_000, totalPaise: 2_000_000 };
    const both = await Promise.allSettled([1, 2].map(() => ask(x.auth, x, { serviceId: x.sid("seats"), expected })));
    expect(both.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect((await x.b()).serviceRemovals).toHaveLength(1);
  });
  it("cancelling before Office approved the service refund keeps both refunds apart, and both go back", async () => {
    const x = await book(["ceramic", "seats"], "full"), r = await off(x, "seats");
    await adminCancelBooking.run({ auth: x.admin, data: { bookingId: x.bookingId, reason: "Studio closed", feeAction: "waive" } } as never);
    expect((await x.b() as Booking & { combinedReturn: { refundPaise: number } }).combinedReturn.refundPaise).toBe(2_000_000);
    await approve(x, r.removalId!); await settle(x);
    const review = await getCombinedReturnReview.run({ auth: x.admin, data: { bookingId: x.bookingId } } as never) as unknown as { reviewToken: string };
    await approveCombinedReturn.run({ auth: x.admin, data: { bookingId: x.bookingId, reviewToken: review.reviewToken, approved: true } } as never); await settle(x);
    expect((await db.collection("payments").where("jobId", "==", x.jobId).get()).docs[0]!.data()).toMatchObject({ status: "refunded", refundAmount: 2_100_000 });
  });
});

describe("extra work on a visit paid when booking", () => {
  const more = (x: { admin: object; jobId: string }, data: object) => createApproval.run({ auth: x.admin, data: { jobId: x.jobId, ...data } } as never) as unknown as Promise<{ approvalId: string; asked: boolean; lessPaise?: number }>;
  const say = (auth: object, approvalId: string, extra: object = {}) => respondToApproval.run({ auth, data: { approvalId, decision: "approved", ...extra } } as never);
  const paint = { lines: [{ kind: "labour", label: "Paint correction", amountPaise: 300_000 }], reason: "The paint has deep marks" };

  it.each(["full", "advance20"] as const)("only the extra is left to pay, and one bill holds everything (%s)", async (choice) => {
    const x = await book(["ceramic"], choice), first = x.cp.payNowPaise;
    const { approvalId } = await more(x, paint);
    expect((await x.j()).totalAmount).toBe(2_000_000);
    await say(x.auth, approvalId);
    const left = 2_300_000 - first;
    expect(await x.j()).toMatchObject({ totalAmount: 2_300_000, additionalWorkDelta: 300_000, paymentStatus: "partial", combinedSettlement: { advanceCapturedPaise: first, balanceDuePaise: left } });
    expect(await x.b()).toMatchObject({ status: "CONFIRMED", totalAmount: 2_000_000, paymentStatus: "partial" });
    // A second extra goes on top the same way.
    await say(x.auth, (await more(x, { ...paint, reason: "One more panel" })).approvalId);
    const last = await payOnline(x);
    expect((await doc<{ amount: number }>("payments", last)).amount).toBe(left + 300_000);
    await capture(last);
    expect(await x.j()).toMatchObject({ paymentStatus: "paid", totalAmount: 2_600_000, combinedSettlement: { balanceDuePaise: 0 } });
    const bills = await invoices(x);
    expect(bills.filter((i) => i["status"] !== "void")).toMatchObject([{ total: 2_600_000, status: "issued", paymentAllocation: { advancePaidPaise: first, settlementPaidPaise: left + 300_000 } }]);
    expect(bills.length).toBe(choice === "full" ? 2 : 1);
    await expect(more(x, paint)).rejects.toThrow("already settled");
  });

  it("a bigger car costs the difference after a yes; the car keeps its size and nothing is added to the work", async () => {
    const x = await book(["film"], "advance20");
    expect(await more(x, { carSize: "hatchback" })).toMatchObject({ asked: false });
    expect(await x.j()).toMatchObject({ carSize: "hatchback", totalAmount: 4_000_000 });
    const { approvalId } = await more(x, { carSize: "suv" });
    expect(await doc("approvals", approvalId)).toMatchObject({ status: "pending", serviceName: "SUV size", priceImpact: 1_000_000, newTotal: 5_000_000 });
    await expect(more(x, { carSize: "van" })).rejects.toThrow("already asked");
    await say(x.auth, approvalId);
    expect(await x.j()).toMatchObject({ carSize: "suv", totalAmount: 5_000_000 });
    expect((await db.collection("vehicles").doc(`v-${x.id}`).get()).get("category")).toBe("suv");
    expect(await more(x, { carSize: "hatchback" })).toMatchObject({ asked: false, lessPaise: 1_000_000, refundPaise: 0 });
    expect(await x.j()).toMatchObject({ carSize: "hatchback", totalAmount: 4_000_000, additionalWorkDelta: 0, combinedSettlement: { balanceDuePaise: 4_000_000 - x.cp.payNowPaise } });
  });

  it("staff record the yes of a customer without the app; Office can for anyone", async () => {
    const x = await book(["ceramic"], "advance20"), team = { uid: `t-${x.id}`, token: { role: "studio", tenantId: x.id, studioId: x.studioId } };
    const { approvalId } = await more(x, paint);
    await expect(say(team, approvalId, { forCustomer: true })).rejects.toThrow("answers in the app");
    await db.collection("customers").doc(`c-${x.id}`).update({ appSince: null });
    await say(team, approvalId, { forCustomer: true });
    expect((await x.j()).totalAmount).toBe(2_300_000);
    await db.collection("customers").doc(`c-${x.id}`).update({ appSince: "2026-01-01" });
    await say(x.admin, (await more(x, { ...paint, reason: "One more panel" })).approvalId, { forCustomer: true });
    expect((await x.j()).totalAmount).toBe(2_600_000);
  });

  it("a lower price comes off what is left to pay, and one bill shows it", async () => {
    const x = await book(["ceramic"], "advance20"), first = x.cp.payNowPaise;
    await expect(createApproval.run({ auth: { uid: `t-${x.id}`, token: { role: "studio", tenantId: x.id, studioId: x.studioId } }, data: { jobId: x.jobId, lessPaise: 100 } } as never)).rejects.toThrow();
    await expect(more(x, { lessPaise: 2_000_000 - first })).rejects.toThrow("what is left to pay");
    expect(await more(x, { lessPaise: 200_000 })).toMatchObject({ asked: false, lessPaise: 200_000, refundPaise: 0 });
    await capture(await payOnline(x));
    expect(await x.j()).toMatchObject({ paymentStatus: "paid", totalAmount: 1_800_000 });
    expect((await invoices(x)).map((i) => i["total"])).toEqual([1_800_000]);
  });

  it("a lower price on a paid visit goes back after the admin's yes, and the visit can still be cancelled whole", async () => {
    const x = await book(["ceramic"], "full"), r = await more(x, { lessPaise: 200_000 }) as unknown as { refundPaise: number; removalId: string };
    expect(r).toMatchObject({ asked: false, refundPaise: 200_000 });
    expect(await x.b()).toMatchObject({ serviceRefundWaiting: true, totalAmount: 2_000_000 });
    expect((await invoices(x))[0]).toMatchObject({ total: 2_000_000, refundedPaise: 200_000 });
    await approve(x, r.removalId); await settle(x);
    expect(await x.b()).toMatchObject({ serviceRefundWaiting: false, serviceRemovals: [{ status: "returned", refundPaise: 200_000 }] });
    expect(await x.j()).toMatchObject({ paymentStatus: "paid", totalAmount: 1_800_000 });
    const seen = await cancelBooking.run({ auth: x.auth, data: { bookingId: x.bookingId, reason: "Plans changed", customerContext: true } } as never);
    expect(seen).toMatchObject({ refundPaise: 1_800_000 });
  });
});

describe("work that stops midway", () => {
  const start = (x: { jobId: string }, status = "IN_PROGRESS") => db.collection("jobs").doc(x.jobId).update({ status });
  const stop = (x: { admin: object; jobId: string }, payPaise?: number) => cancelStartedJob.run({ auth: x.admin, data: { jobId: x.jobId, reason: "Work stopped early", ...(payPaise === undefined ? {} : { payPaise }) } } as never);

  it("they pay for the work done and the rest goes back the way it was paid", async () => {
    const x = await book(["ceramic"], "full"); await start(x);
    await expect(stop(x, 2_100_000)).rejects.toThrow("They agreed to ₹20,000");
    expect(await stop(x, 500_000)).toMatchObject({ refundPaise: 1_500_000, leftPaise: 0 });
    expect(await x.j()).toMatchObject({ status: "CANCELLED" });
    expect(await x.b()).toMatchObject({ status: "CANCELLED", cancelledBy: "admin", combinedReturn: { stopped: true, feePaise: 500_000, refundPaise: 1_500_000, status: "awaiting_admin" } });
  });

  it("nothing to pay: a booking paid online never loses its money", async () => {
    const x = await book(["ceramic"], "advance20"); await start(x);
    expect(await stop(x)).toMatchObject({ refundPaise: x.cp.payNowPaise });
    expect((await x.b())).toMatchObject({ combinedReturn: { feePaise: 0, refundPaise: x.cp.payNowPaise } });
  });

  it("not enough paid yet: the price comes down to the work done and the car is handed over as usual", async () => {
    const x = await book(["ceramic"], "advance20"), first = x.cp.payNowPaise; await start(x);
    expect(await stop(x, 1_200_000)).toMatchObject({ refundPaise: 0, leftPaise: 1_200_000 - first });
    expect(await x.j()).toMatchObject({ status: "IN_PROGRESS", totalAmount: 1_200_000, combinedSettlement: { balanceDuePaise: 1_200_000 - first } });
    const last = await payOnline(x); await capture(last);
    expect(await x.j()).toMatchObject({ paymentStatus: "paid" });
    expect((await invoices(x)).filter((i) => i["status"] !== "void")).toMatchObject([{ total: 1_200_000 }]);
  });

  it("finished work is not stopped any more", async () => {
    const x = await book(["ceramic"], "full"); await start(x, "READY_FOR_DELIVERY");
    await expect(stop(x, 500_000)).rejects.toThrow("The work is finished");
  });
});
