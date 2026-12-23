// Money for store sales. A sale gets the same Payment and Invoice records as a service, so the day close,
// reports, bills and the customer's payments all include it. Prices include GST; while GST is off the bill shows none.
import { HttpsError } from "firebase-functions/v2/https";
import { randomUUID } from "node:crypto";
import type { Firestore, Transaction } from "firebase-admin/firestore";
import type { AuthorizedUser } from "@autodeck/auth";
import type { Customer, Invoice, Payment, StoreOrder, StorePayMethod, StudioConfig } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { writeAuditLog } from "../middleware/audit.js";
import { allocateInvoiceNumber } from "./invoice-counter.js";
import { netFromGross } from "./invoice-builder.js";
import { taxFor } from "./pricing.js";

export interface StorePayInput { method: StorePayMethod; reference?: string | undefined }

/** Same office policy as service payments: only the office can see that money reached the account. */
export function assertMayTake(user: AuthorizedUser, pay: StorePayInput): void {
  if (pay.method !== "cash" && user.claims.role !== "admin") {
    throw new HttpsError("permission-denied", "Only the office can record account payments. Staff can record cash payments.");
  }
}

type BillLines = Pick<Invoice, "lineItems" | "subtotal" | "discount" | "discountDescription" | "taxRatePercent" | "taxDescription" | "tax" | "total">;

/** Bill amounts from the order. Always: subtotal - discount + tax = total. */
export function storeBillAmounts(o: StoreOrder, tax: { taxRatePercent: number; taxDescription: string }): BillLines {
  const net = (gross: number) => netFromGross(gross, tax.taxRatePercent);
  const lineItems: Invoice["lineItems"] = o.lines.map((l) => ({
    description: l.variantLabel ? `${l.name} (${l.variantLabel})` : l.name, quantity: l.quantity, unitPrice: net(l.unitPaise), total: net(l.linePaise),
  }));
  if (o.deliveryPaise > 0) lineItems.push({ description: "Delivery", quantity: 1, unitPrice: net(o.deliveryPaise), total: net(o.deliveryPaise) });
  const subtotal = lineItems.reduce((s, l) => s + l.total, 0);
  const off = o.discountPaise + (o.exchangeOf?.creditPaise ?? 0);
  const taxable = off === 0 ? subtotal : net(o.totalPaise);
  return {
    lineItems, subtotal, discount: subtotal - taxable,
    discountDescription: off === 0 ? null : o.exchangeOf ? `Exchange credit from ${o.exchangeOf.number}` : "Discount",
    taxRatePercent: tax.taxRatePercent, taxDescription: tax.taxDescription, tax: o.totalPaise - taxable, total: o.totalPaise,
  };
}

/**
 * Take the money for an order and write its bill. Call after every other read in the transaction and
 * before any write: it reads, then takes the next bill number. Returns the fields to put on the order.
 */
export async function settleStoreOrder(
  tx: Transaction, db: Firestore, user: AuthorizedUser, o: StoreOrder, pay: StorePayInput | null, now: string,
): Promise<Pick<StoreOrder, "paid" | "paymentId" | "invoiceId" | "invoiceNumber">> {
  if (o.totalPaise > 0 && !pay) throw new HttpsError("failed-precondition", "Choose how the customer paid.");
  if (pay) assertMayTake(user, pay);
  const [configSnap, customerSnap] = await Promise.all([
    tx.get(db.collection(COLLECTIONS.studioConfig()).doc(o.studioId)),
    o.customerId ? tx.get(db.collection(COLLECTIONS.customers()).doc(o.customerId)) : null,
  ]);
  const config = configSnap.data() as StudioConfig | undefined;
  const mine = config?.tenantId === o.tenantId ? config : undefined;
  const name = (customerSnap?.data() as Customer | undefined)?.name || o.buyerName || null;
  const invoiceNumber = await allocateInvoiceNumber(tx, db, o.tenantId);

  const invoiceRef = db.collection(COLLECTIONS.invoices()).doc(`inv_${o.id}`);
  const paymentRef = o.totalPaise > 0 ? db.collection(COLLECTIONS.payments()).doc(`pay_${o.id}`) : null;
  const invoice: Invoice = {
    id: invoiceRef.id, tenantId: o.tenantId, studioId: o.studioId, jobId: null, bookingId: null, vehicleId: null,
    storeOrderId: o.id, customerId: o.customerId, paymentId: paymentRef?.id ?? null, invoiceNumber,
    ...storeBillAmounts(o, taxFor(mine)), currency: "INR", status: "issued",
    ...(name ? { customerSnapshot: { name } } : {}), ...(mine?.invoiceIssuer ? { issuerSnapshot: structuredClone(mine.invoiceIssuer) } : {}),
    pdfUrl: null, publicToken: randomUUID(), issuedAt: now, voidedAt: null, voidedReason: null, createdAt: now, updatedAt: now,
  };
  tx.create(invoiceRef, invoice);
  if (paymentRef && pay) {
    const payment: Payment = {
      id: paymentRef.id, tenantId: o.tenantId, studioId: o.studioId, targetType: "store", storeOrderId: o.id,
      jobId: null, bookingId: null, membershipId: null, customerId: o.customerId, amount: o.totalPaise, currency: "INR",
      method: pay.method, status: "completed", razorpayPaymentLinkId: null, razorpayPaymentId: null, razorpayOrderId: null,
      razorpayRefundId: null, refundAmount: null, manualReference: pay.reference ?? null, recordedBy: user.uid, invoiceId: invoiceRef.id,
      providerEventId: null, completedAt: now, failedAt: null, cancelledAt: null, refundedAt: null, createdAt: now, updatedAt: now,
    };
    tx.create(paymentRef, payment);
    writeAuditLog(tx, {
      action: "payment.completed", entityType: "Payment", entityId: payment.id, user, studioId: o.studioId,
      after: { method: pay.method, amount: payment.amount, status: "completed", invoiceId: invoice.id }, metadata: { storeOrder: o.number },
    });
  }
  writeAuditLog(tx, {
    action: "invoice.issued", entityType: "Invoice", entityId: invoice.id, user, studioId: o.studioId,
    after: { invoiceNumber, total: invoice.total, status: "issued" }, metadata: { storeOrder: o.number },
  });
  return { paid: true, paymentId: paymentRef?.id ?? null, invoiceId: invoice.id, invoiceNumber };
}

interface Hop { payment: Payment | null; invoice: Invoice | null }

/**
 * The payments a refund can come from: this sale's own, then those of the sale it was exchanged from,
 * because an exchange pays part of the new item with the old one's money.
 */
export async function readStoreMoneyTrail(tx: Transaction, db: Firestore, order: StoreOrder): Promise<Hop[]> {
  const hops: Hop[] = [];
  let o: StoreOrder | undefined = order;
  for (let i = 0; o && i < 20; i++) {
    const [p, inv]: FirebaseFirestore.DocumentSnapshot[] = await Promise.all([
      tx.get(db.collection(COLLECTIONS.payments()).doc(o.paymentId ?? "none")), tx.get(db.collection(COLLECTIONS.invoices()).doc(o.invoiceId ?? "none")),
    ]) as FirebaseFirestore.DocumentSnapshot[];
    hops.push({ payment: (p?.data() as Payment | undefined) ?? null, invoice: (inv?.data() as Invoice | undefined) ?? null });
    const from: string | undefined = o.exchangeOf?.orderId;
    const parent: StoreOrder | undefined = from ? (await tx.get(db.collection(COLLECTIONS.storeOrders()).doc(from))).data() as StoreOrder | undefined : undefined;
    o = parent && parent.tenantId === order.tenantId ? parent : undefined;
  }
  return hops;
}

/** Record money given back to the buyer. Each part goes back the way it was paid, and counts on the day it is returned. */
export function writeStoreRefund(
  tx: Transaction, db: Firestore, user: AuthorizedUser, hops: Hop[], amountPaise: number, r: { id: string; why: string; now: string; number: string },
): void {
  let left = amountPaise;
  for (const { payment: p, invoice: inv } of hops) {
    if (left === 0) break;
    if (!p) continue;
    const part = Math.min(left, p.amount - (p.refundAmount ?? 0));
    if (part <= 0) continue;
    left -= part;
    const refundAmount = (p.refundAmount ?? 0) + part;
    tx.update(db.collection(COLLECTIONS.payments()).doc(p.id), {
      refundAmount, status: refundAmount === p.amount ? "refunded" : "partially_refunded", refundedAt: r.now, updatedAt: r.now,
    });
    tx.create(db.collection(COLLECTIONS.paymentRefunds()).doc(`pr_${p.id}_${r.id}`), {
      paymentId: p.id, tenantId: p.tenantId, amountPaise: part, currency: "INR", source: "store", createdAt: r.now,
    });
    writeAuditLog(tx, {
      action: "payment.refunded", entityType: "Payment", entityId: p.id, user, studioId: p.studioId,
      before: { refundAmount: p.refundAmount ?? 0 }, after: { refundAmount, amountPaise: part, method: p.method, reason: r.why }, metadata: { storeOrder: r.number },
    });
    if (inv && inv.status !== "void") {
      const back = (inv.refundedPaise ?? 0) + part, all = back === inv.total;
      tx.update(db.collection(COLLECTIONS.invoices()).doc(inv.id), {
        refundedPaise: back, updatedAt: r.now, ...(all ? { status: "void", voidedAt: r.now, voidedReason: `Refunded: ${r.why}` } : {}),
      });
      if (all) writeAuditLog(tx, { action: "invoice.voided", entityType: "Invoice", entityId: inv.id, user, studioId: inv.studioId, before: { status: inv.status }, after: { status: "void", reason: r.why } });
    }
  }
  if (left > 0) throw new HttpsError("failed-precondition", "This is more than the customer paid. Nothing was changed.");
}
