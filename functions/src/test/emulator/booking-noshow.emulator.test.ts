/**
 * Emulator tests for no-show resolution through the real callables, documents seeded directly. Local only: the
 * refund outbox is a RESERVATION (never submitted here, no provider call). Mapped default (owner-approved 2 Nov):
 * The charge is the late charge of the work (core cancel-charge.ts), never more than was paid or agreed to. */
import { describe, it, expect } from "vitest";
import { getFirestore } from "firebase-admin/firestore";
import { BOOKING_RULES } from "@autodeck/core";
import { previewNoShowResolution, resolveNoShow } from "../../functions/booking/noShowReview.js";

const db = getFirestore();
const TENANT = "ns-tenant";
const STUDIO = "ns-studio";
let seq = 0;
const uid = (p: string) => `${p}-${Date.now()}-${(seq += 1)}`;
const admin = () => ({ uid: uid("admin"), token: { role: "admin", tenantId: TENANT, studioId: null }, rawToken: "t" });
const customer = () => ({ uid: uid("c"), token: { role: "customer", tenantId: TENANT, studioId: null }, rawToken: "t" });

async function seed(o: { category: string | null; total: number; paid: number; method?: string; snapshot?: boolean; rules?: boolean }) {
  const now = new Date().toISOString();
  const bookingId = uid("bk");
  await db.collection("bookings").doc(bookingId).set({
    id: bookingId, tenantId: TENANT, studioId: STUDIO, customerId: uid("cu"), status: "CANCELLED", missedAt: now,
    scheduledAt: new Date(Date.now() - 3600000).toISOString(), totalAmount: o.total,
    // Subtotal INCLUDES pickup+drop; the approved basis excludes all transport and the membership discount.
    ...(o.snapshot ? { priceBreakdown: { subtotal: o.total + 10000, pickupFee: 5000, dropFee: 5000, membershipDiscount: 10000, taxRatePercent: 0, tax: 0, total: o.total } } : {}),
    ...(o.rules ? { bookingRules: BOOKING_RULES } : {}),
    ...(o.category ? { cancelCategories: [o.category] } : {}), createdAt: now, updatedAt: now,
  });
  let paymentId: string | null = null;
  if (o.paid > 0) {
    paymentId = uid("pay");
    await db.collection("payments").doc(paymentId).set({
      id: paymentId, tenantId: TENANT, studioId: STUDIO, bookingId, jobId: null, customerId: uid("cu"), amount: o.paid, currency: "INR",
      method: o.method ?? "razorpay_payment_link", status: "completed", razorpayPaymentId: "rzp_fixture", refundAmount: null, createdAt: now, updatedAt: now,
    });
  }
  return { bookingId, paymentId };
}
const preview = (bookingId: string) => previewNoShowResolution.run({ data: { bookingId }, auth: admin() } as never) as Promise<any>;
const resolve = (data: Record<string, unknown>, auth: unknown = admin()) => resolveNoShow.run({ data, auth } as never) as Promise<any>;
const bk = async (id: string) => (await db.collection("bookings").doc(id).get()).data() as Record<string, any>;

describe("no-show resolution (fixture money, reservation only)", () => {
  it("offers the late charge of the work, without pickup and drop, or everything back", async () => {
    // work = 110000 - 5000 pickup - 5000 drop - 10000 discount = 90000; 20% = 18000.
    const a = await seed({ category: "washing", total: 100000, paid: 100000, snapshot: true, rules: true });
    expect(await preview(a.bookingId)).toMatchObject({
      mappedDefault: { key: "late_charge", chargePaise: 18000, refundPaise: 82000 },
      candidates: [{ key: "late_charge", chargePaise: 18000, refundPaise: 82000 }, { key: "waive", chargePaise: 0, refundPaise: 100000 }],
    });
  });

  it("a visit booked before these rules never pays more than it was promised: Rs 100 on a wash", async () => {
    const old = await seed({ category: "washing", total: 100000, paid: 100000, snapshot: true });
    expect((await preview(old.bookingId)).mappedDefault).toMatchObject({ chargePaise: 10000, refundPaise: 90000 });
  });

  it("the admin can refund everything instead", async () => {
    const s = await seed({ category: "ppf", total: 500000, paid: 100000, snapshot: true, rules: true });
    expect((await preview(s.bookingId)).mappedDefault).toMatchObject({ chargePaise: 49000, refundPaise: 51000 });
    await resolve({ bookingId: s.bookingId, resolution: "waive", reason: "family emergency" });
    expect(await bk(s.bookingId)).toMatchObject({ noShowResolution: "waive", noShowChargePaise: 0, refundStatus: "reserved" });
  });

  it("charge with no amount applies the mapped default and reserves captured minus charge (a reservation, not a refund)", async () => {
    const s = await seed({ category: "ppf", total: 500000, paid: 500000, snapshot: true });
    // service = 510000 - 5000 - 5000 - 10000 = 490000; 10% = 49000, refund 451000.
    const r = await resolve({ bookingId: s.bookingId, resolution: "charge", reason: "no contact" });
    expect(r).toMatchObject({ resolved: true, chargePaise: 49000 });
    const rr = (await db.collection("refundRequests").doc(r.refundRequestId).get()).data()!;
    expect(rr).toMatchObject({ amountPaise: 451000, status: "reserved", paymentId: s.paymentId });
    expect(rr["providerRefundId"]).toBeNull();
    expect(await bk(s.bookingId)).toMatchObject({ noShowResolution: "charge", noShowChargePaise: 49000, noShowMappedDefaultPaise: 49000, refundStatus: "reserved", cancellationFeeStatus: "withheld" });
    expect((await bk(s.bookingId))["noShowChargeException"]).toBeUndefined();
    expect((await db.collection("payments").doc(s.paymentId!).get()).data()).toMatchObject({ status: "completed", refundAmount: null });
  });

  it("a smaller charge is recorded as a labelled exception; a bigger one than the customer agreed to is refused", async () => {
    const s = await seed({ category: "washing", total: 100000, paid: 100000, snapshot: true, rules: true });
    await expect(resolve({ bookingId: s.bookingId, resolution: "charge", chargePaise: 25000, reason: "too much" })).rejects.toMatchObject({ code: "invalid-argument" });
    await resolve({ bookingId: s.bookingId, resolution: "charge", chargePaise: 5000, reason: "customer agreed by phone" });
    expect(await bk(s.bookingId)).toMatchObject({ noShowChargePaise: 5000, noShowMappedDefaultPaise: 18000, noShowChargeException: true, noShowReason: "customer agreed by phone" });
  });

  it("waive refunds nothing inline, reserves the full amount and is marked waived", async () => {
    const s = await seed({ category: "washing", total: 100000, paid: 100000 });
    const r = await resolve({ bookingId: s.bookingId, resolution: "waive", reason: "goodwill, studio fault" });
    const rr = (await db.collection("refundRequests").doc(r.refundRequestId).get()).data()!;
    expect(rr).toMatchObject({ amountPaise: 100000, status: "reserved" });
    expect(await bk(s.bookingId)).toMatchObject({ cancellationFeeStatus: "waived", noShowChargePaise: 0 });
  });

  it("a second resolution is refused and creates no second reservation", async () => {
    const s = await seed({ category: "washing", total: 100000, paid: 100000, snapshot: true });
    await resolve({ bookingId: s.bookingId, resolution: "charge", reason: "no contact" });
    await expect(resolve({ bookingId: s.bookingId, resolution: "waive", reason: "changed mind" })).rejects.toMatchObject({ code: "already-exists" });
    const reqs = await db.collection("refundRequests").where("paymentId", "==", s.paymentId).get();
    expect(reqs.docs.filter((d) => d.id.startsWith("rr_")).length).toBe(1); // the other doc is the active_ guard
  });

  it("a customer cannot preview or resolve", async () => {
    const s = await seed({ category: "washing", total: 100000, paid: 100000 });
    await expect(resolve({ bookingId: s.bookingId, resolution: "waive", reason: "x y z" }, customer())).rejects.toMatchObject({ code: "permission-denied" });
    await expect(previewNoShowResolution.run({ data: { bookingId: s.bookingId }, auth: customer() } as never)).rejects.toMatchObject({ code: "permission-denied" });
    expect((await bk(s.bookingId))["noShowResolution"]).toBeUndefined();
  });

  it("charge above the captured amount is refused; manual-payment refund is refused; reopen is held", async () => {
    const a = await seed({ category: "washing", total: 100000, paid: 100000 });
    await expect(resolve({ bookingId: a.bookingId, resolution: "charge", chargePaise: 200000, reason: "too much" })).rejects.toMatchObject({ code: "invalid-argument" });
    const c = await seed({ category: "washing", total: 100000, paid: 100000, method: "cash", snapshot: true });
    await expect(resolve({ bookingId: c.bookingId, resolution: "charge", reason: "cash no show" })).rejects.toMatchObject({ code: "failed-precondition" });
    await expect(resolve({ bookingId: a.bookingId, resolution: "reopen", reason: "try reopen" })).rejects.toMatchObject({ code: "failed-precondition" });
    expect((await bk(a.bookingId))["noShowResolution"]).toBeUndefined();
  });

  it("a missing or too-short reason is refused for charge, waive and exception, with no state change", async () => {
    const s = await seed({ category: "washing", total: 100000, paid: 100000 });
    for (const reason of [undefined, "", "  ", "ab"]) {
      const data: Record<string, unknown> = { bookingId: s.bookingId, resolution: "waive" };
      if (reason !== undefined) data["reason"] = reason;
      await expect(resolve(data)).rejects.toMatchObject({ code: "invalid-argument" });
    }
    await expect(resolve({ bookingId: s.bookingId, resolution: "charge", chargePaise: 25000, reason: "x" })).rejects.toMatchObject({ code: "invalid-argument" });
    expect((await bk(s.bookingId))["noShowResolution"]).toBeUndefined();
    expect((await db.collection("refundRequests").where("paymentId", "==", s.paymentId).get()).size).toBe(0);
  });

  it("the audit entry carries the admin actor, the reason, the mapped default and the exception flag", async () => {
    const s = await seed({ category: "washing", total: 100000, paid: 100000, snapshot: true, rules: true });
    const auth = admin();
    await resolve({ bookingId: s.bookingId, resolution: "charge", chargePaise: 5000, reason: "customer agreed by phone" }, auth);
    const logs = await db.collection("auditLog").where("entityId", "==", s.bookingId).where("action", "==", "booking.noshow_resolved").get();
    expect(logs.size).toBe(1);
    expect(logs.docs[0]!.data()).toMatchObject({
      performedBy: auth.uid, performedByRole: "admin",
      after: { resolution: "charge", chargePaise: 5000, reason: "customer agreed by phone", mappedDefaultPaise: 18000, exception: true },
    });
    expect((await bk(s.bookingId))["noShowResolvedBy"]).toBe(auth.uid);
  });
});
