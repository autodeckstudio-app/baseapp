import { randomUUID } from "node:crypto";
import type { Firestore } from "firebase-admin/firestore";
import type { AuthorizedUser } from "@autodeck/auth";
import type { Customer, Invoice, Membership, MembershipPlan, Payment, StudioConfig } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { writeAuditLog } from "../middleware/audit.js";
import { netFromGross } from "./invoice-builder.js";
import { allocateInvoiceNumber } from "./invoice-counter.js";
import { taxFor } from "./pricing.js";

const systemUser = (tenantId: string): AuthorizedUser =>
  ({ uid: "system", displayName: "AutoDeck", email: null, claims: { role: "system", tenantId, studioId: null } }) as unknown as AuthorizedUser;

/** "AutoDeck Club, Gold plan", with why the price is lower than the plan's when it is. */
export function clubBillWords(m: Pick<Membership, "tier" | "upgradeFromMembershipId" | "countedWash">, planName: string | undefined): string {
  const name = planName?.trim() || `${m.tier.charAt(0).toUpperCase()}${m.tier.slice(1)}`;
  return [
    "AutoDeck Club", /\bplan$/i.test(name) ? name : `${name} plan`,
    m.upgradeFromMembershipId ? "upgrade" : m.countedWash ? "first wash already paid" : null,
  ].filter(Boolean).join(", ");
}

/**
 * Buying a Club plan makes a bill (owner, 30 Dec 2026), whichever way it was paid. The bill is for the money that came
 * in: a wash that counted keeps its own bill, and an upgrade is only the difference. One payment has one bill, so this
 * is safe to run again. Money that arrives for a plan which already ended before it began goes back, so it gets none.
 * When the money of a plan is given back, its bill is cancelled here if the refund did not do it already.
 */
export async function settleClubBill(db: Firestore, paymentId: string): Promise<"made" | "cancelled" | "nothing"> {
  return db.runTransaction(async (tx) => {
    const paymentRef = db.collection(COLLECTIONS.payments()).doc(paymentId);
    const billRef = db.collection(COLLECTIONS.invoices()).doc(`inv_${paymentId}`);
    const [paymentSnap, billSnap] = await tx.getAll(paymentRef, billRef);
    const p = paymentSnap?.data() as Payment | undefined;
    if (!p || p.targetType !== "membership" || !p.membershipId) return "nothing";
    const user = systemUser(p.tenantId), now = new Date().toISOString();

    if (billSnap?.exists) {
      const bill = billSnap.data() as Invoice, back = p.refundAmount ?? 0;
      if (bill.status === "void" || back <= (bill.refundedPaise ?? 0)) return "nothing";
      const all = back >= bill.total;
      tx.update(billRef, { refundedPaise: back, updatedAt: now, ...(all ? { status: "void", voidedAt: now, voidedReason: "Refunded" } : {}) });
      if (!all) return "nothing";
      writeAuditLog(tx, { action: "invoice.voided", entityType: "Invoice", entityId: bill.id, user, studioId: bill.studioId, before: { status: bill.status }, after: { status: "void", reason: "refund" } });
      return "cancelled";
    }

    if (p.status !== "completed" || p.invoiceId || !(p.amount > 0)) return "nothing";
    const m = (await tx.get(db.collection(COLLECTIONS.memberships()).doc(p.membershipId))).data() as Membership | undefined;
    if (!m || m.tenantId !== p.tenantId || (!m.activatedAt && m.status !== "pending")) return "nothing";
    const [plan, customer] = await tx.getAll(
      db.collection(COLLECTIONS.membershipPlans()).doc(m.planId || "none"),
      db.collection(COLLECTIONS.customers()).doc(p.customerId || "none"),
    );
    const studio = (await tx.get(db.collection(COLLECTIONS.studioConfig()).where("tenantId", "==", p.tenantId).limit(1))).docs[0];
    if (!studio) throw new Error("Club bill: this business has no studio settings, so the bill has no sender.");
    const config = studio.data() as StudioConfig, tax = taxFor(config);
    const name = (customer?.data() as Customer | undefined)?.name;
    const invoiceNumber = await allocateInvoiceNumber(tx, db, p.tenantId); // the last read: it writes the next number

    const net = netFromGross(p.amount, tax.taxRatePercent), at = p.completedAt ?? now;
    const bill: Invoice = {
      id: billRef.id, tenantId: p.tenantId, studioId: studio.id, jobId: null, bookingId: null, vehicleId: null,
      membershipId: p.membershipId, customerId: p.customerId, paymentId, invoiceNumber,
      lineItems: [{ description: clubBillWords(m, (plan?.data() as MembershipPlan | undefined)?.name), quantity: 1, unitPrice: net, total: net }],
      subtotal: net, discount: 0, discountDescription: null,
      taxRatePercent: tax.taxRatePercent, taxDescription: tax.taxDescription, tax: p.amount - net, total: p.amount, currency: "INR", status: "issued",
      ...(name ? { customerSnapshot: { name } } : {}), ...(config.invoiceIssuer ? { issuerSnapshot: structuredClone(config.invoiceIssuer) } : {}),
      pdfUrl: null, publicToken: randomUUID(), issuedAt: at, voidedAt: null, voidedReason: null, createdAt: now, updatedAt: now,
    };
    tx.create(billRef, bill);
    tx.update(paymentRef, { invoiceId: billRef.id, updatedAt: now });
    writeAuditLog(tx, {
      action: "invoice.issued", entityType: "Invoice", entityId: billRef.id, user, studioId: studio.id,
      after: { invoiceNumber, total: bill.total, status: "issued" }, metadata: { membershipId: p.membershipId, paymentId },
    });
    return "made";
  });
}
