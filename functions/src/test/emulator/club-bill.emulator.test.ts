/**
 * TEST. Buying a Club plan makes one bill for the money that came in, whichever way it was paid, and giving the money
 * back cancels it (owner, 30 Dec 2026). Real Firestore emulator, fixtures only.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { getFirestore } from "firebase-admin/firestore";
import type { Invoice, Payment } from "@autodeck/core";
import { createWalkinMembership } from "../../functions/membership/createWalkinMembership.js";
import { settleClubBill } from "../../lib/club-bill.js";
import { assertInvoicePdfReady } from "../../lib/invoice-pdf.js";
import { processProviderEvent } from "../../lib/razorpay-webhook.js";
import type { ProviderWebhookEvent } from "../../lib/payment-provider.js";

const db = getFirestore();
const T = "cb-tenant", S = "cb-studio", AT = "2026-10-05T06:00:00.000Z";
const issuer = { tradeName: "AutoDeck", address: "Test address", phone: "+910000000000", gstRegistered: false };
let n = 0;

/** One plan bought and paid for. */
async function bought(plan: Record<string, unknown> = {}, pay: Record<string, unknown> = {}): Promise<string> {
  const id = `cb-${++n}`;
  await db.collection("memberships").doc(`m-${id}`).set({ id: `m-${id}`, tenantId: T, customerId: "cb-cust", planId: "cb-gold", tier: "gold", status: "active", activatedAt: AT, ...plan });
  await db.collection("payments").doc(id).set({
    id, tenantId: T, studioId: null, targetType: "membership", membershipId: `m-${id}`, jobId: null, bookingId: null, customerId: "cb-cust", amount: 999_00, currency: "INR",
    method: "razorpay_payment_link", status: "completed", razorpayPaymentId: `rzp-${id}`, invoiceId: null, refundAmount: null, completedAt: AT, createdAt: AT, updatedAt: AT, ...pay,
  });
  return id;
}
const bill = async (id: string) => (await db.collection("invoices").doc(`inv_${id}`).get()).data() as Invoice | undefined;
const payment = async (id: string) => (await db.collection("payments").doc(id).get()).data() as Payment;

beforeAll(async () => {
  await db.collection("studioConfig").doc(S).set({ tenantId: T, invoiceIssuer: issuer });
  await db.collection("customers").doc("cb-cust").set({ id: "cb-cust", tenantId: T, name: "Asha" });
  await db.collection("membershipPlans").doc("cb-gold").set({ id: "cb-gold", tenantId: T, name: "Gold", tier: "gold", priceInPaise: 999_00, includedWashes: 4, discountPercent: 0, active: true });
});

describe("the bill for a Club plan", () => {
  it("is made once, for the money paid, and is ready to print", async () => {
    const id = await bought();
    const made = await Promise.all([settleClubBill(db, id), settleClubBill(db, id)]);
    expect(made.sort()).toEqual(["made", "nothing"]);
    const b = (await bill(id))!;
    expect(b).toMatchObject({
      studioId: S, membershipId: `m-${id}`, paymentId: id, customerId: "cb-cust", jobId: null, vehicleId: null, status: "issued", issuedAt: AT,
      total: 999_00, subtotal: 999_00, discount: 0, tax: 0, customerSnapshot: { name: "Asha" }, issuerSnapshot: issuer,
      lineItems: [{ description: "AutoDeck Club, Gold plan", quantity: 1, unitPrice: 999_00, total: 999_00 }],
    });
    expect(b.invoiceNumber).toMatch(/^INV-\d{4}-\d+$/);
    expect((await payment(id)).invoiceId).toBe(b.id);
    expect(() => assertInvoicePdfReady(b)).not.toThrow();
    expect((await db.collection("auditLog").where("entityId", "==", b.id).get()).docs.map((d) => d.get("action"))).toEqual(["invoice.issued"]);
  });

  it("is only for what came in when a wash counted or an earlier plan was upgraded", async () => {
    const washed = await bought({ countedWash: { jobId: "j", paise: 600_00, day: "2026-10-05", endsWithDay: true } }, { amount: 399_00 });
    const upgraded = await bought({ upgradeFromMembershipId: "m-old" }, { amount: 500_00 });
    await Promise.all([settleClubBill(db, washed), settleClubBill(db, upgraded)]);
    expect(await bill(washed)).toMatchObject({ total: 399_00, lineItems: [{ description: "AutoDeck Club, Gold plan, first wash already paid" }] });
    expect(await bill(upgraded)).toMatchObject({ total: 500_00, lineItems: [{ description: "AutoDeck Club, Gold plan, upgrade" }] });
  });

  it("a plan sold for cash at the counter gets the same bill", async () => {
    await db.collection("customers").doc("cb-walkin").set({ id: "cb-walkin", tenantId: T, name: "Ravi" });
    const r = await (createWalkinMembership as unknown as { run: (q: unknown) => Promise<{ paymentId: string }> }).run({
      auth: { uid: "cb-admin", token: { role: "admin", tenantId: T, studioId: null }, rawToken: "x" }, data: { customerId: "cb-walkin", planId: "cb-gold", method: "cash" },
    });
    expect(await settleClubBill(db, r.paymentId)).toBe("made");
    expect(await bill(r.paymentId)).toMatchObject({ customerId: "cb-walkin", total: 999_00 });
  });

  it("is not made before the money, or for money that only goes back", async () => {
    const waiting = await bought({ status: "pending", activatedAt: null }, { status: "pending", completedAt: null });
    const tooLate = await bought({ status: "cancelled", activatedAt: null });
    expect(await settleClubBill(db, waiting)).toBe("nothing");
    expect(await settleClubBill(db, tooLate)).toBe("nothing");
    expect([await bill(waiting), await bill(tooLate)]).toEqual([undefined, undefined]);
  });

  it("is cancelled when the money is given back, whichever way the refund is recorded", async () => {
    const online = await bought(), outbox = await bought();
    await Promise.all([settleClubBill(db, online), settleClubBill(db, outbox)]);
    const r = await processProviderEvent(db, {
      eventType: "refund.processed", providerEventId: "cb-evt", providerPaymentId: `rzp-${online}`, providerPaymentLinkId: null, providerRefundId: "cb-rfnd", referenceId: online, amount: 999_00, currency: "INR",
      providerRefundAmount: 999_00, providerRefundCurrency: "INR", providerRefundReceipt: null, providerRefundPaymentId: `rzp-${online}`, providerRefundStatus: "processed",
    } as unknown as ProviderWebhookEvent);
    expect(r.outcome).toBe("refunded");
    expect((await bill(online))!.status).toBe("void");
    expect((await db.collection("memberships").doc(`m-${online}`).get()).get("status")).toBe("cancelled");

    await db.collection("payments").doc(outbox).update({ status: "refunded", refundAmount: 999_00 });
    expect(await settleClubBill(db, outbox)).toBe("cancelled");
    expect(await settleClubBill(db, outbox)).toBe("nothing");
    expect(await bill(outbox)).toMatchObject({ status: "void", refundedPaise: 999_00 });
  });
});
