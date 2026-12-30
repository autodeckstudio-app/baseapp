import type { Firestore } from "firebase-admin/firestore";
import { HttpsError } from "firebase-functions/v2/https";
import type { Payment } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { localToUTC, addDays } from "./schedule.js";

// Money in and money back, each on the day it really happened (Asia/Kolkata).
// A sale stays on the day it was paid even after a refund changes the payment's status;
// the refund counts on the day the money went back. Day close, the monthly report and the
// accountant view all read from here, so their numbers agree.

/** Most rows one report may read. Past this the report stops instead of showing a part total. */
export const PAYMENT_MONEY_CAP = 5000;

/** Statuses of a payment whose money was received, whatever happened to it later. */
const RECEIVED_STATUSES = ["completed", "partially_refunded", "refunded"] as const;

export interface RefundPaid {
  paymentId: string | null;
  method: Payment["method"];
  amountPaise: number;
  at: string;
}

/** UTC bounds of one IST day ("YYYY-MM-DD") or month ("YYYY-MM"): from <= t < to. */
export function istPeriod(dateOrMonth: string): { from: string; to: string } {
  const month = dateOrMonth.length === 7;
  const first = month ? `${dateOrMonth}-01` : dateOrMonth;
  const next = month ? `${addDays(first, 31).slice(0, 7)}-01` : addDays(first, 1);
  return {
    from: localToUTC(first, "00:00", "Asia/Kolkata").toISOString(),
    to: localToUTC(next, "00:00", "Asia/Kolkata").toISOString(),
  };
}

function inPeriod(iso: string | null | undefined, period: { from: string; to: string }): boolean {
  const t = Date.parse(iso ?? "");
  return t >= Date.parse(period.from) && t < Date.parse(period.to);
}

function assertWithinCap(size: number): void {
  if (size > PAYMENT_MONEY_CAP) throw new HttpsError("resource-exhausted", "Too many payments for one report. No part total is shown.");
}

/**
 * Club plans and gifts are sold by AutoDeck, not by one studio, so their payments carry no studio. The money is still
 * in this studio's drawer and bank, so its reports count it. With a second studio, these need a studio of their own first.
 */
const studioOf = (d: { studioId?: string | null }, studioId: string) => d.studioId ?? studioId;

/** Every payment received in the period, newest first, including ones refunded later. */
export async function readReceivedPayments(db: Firestore, tenantId: string, studioId: string, dateOrMonth: string): Promise<Payment[]> {
  const period = istPeriod(dateOrMonth);
  const received = (studio: string | null) => db.collection(COLLECTIONS.payments())
    .where("tenantId", "==", tenantId)
    .where("studioId", "==", studio)
    .where("status", "in", [...RECEIVED_STATUSES])
    .where("completedAt", ">=", period.from)
    .where("completedAt", "<", period.to)
    .orderBy("completedAt", "desc")
    .limit(PAYMENT_MONEY_CAP + 1)
    .get();
  const docs = (await Promise.all([received(studioId), received(null)])).flatMap((snap) => snap.docs);
  assertWithinCap(docs.length);
  return docs.map((d) => d.data() as Payment).filter((p) => inPeriod(p.completedAt, period))
    .sort((a, b) => (b.completedAt ?? "").localeCompare(a.completedAt ?? ""));
}

/**
 * Every refund paid back in the period. Service returns on visits and excess counter cash keep
 * their own ledgers (visit-return-ledger, offline-ledger) and are not repeated here.
 */
export async function readRefundsPaid(db: Firestore, tenantId: string, studioId: string, dateOrMonth: string): Promise<RefundPaid[]> {
  const period = istPeriod(dateOrMonth);
  const between = (collection: string, field: string) => db.collection(collection)
    .where(field, ">=", period.from).where(field, "<", period.to).limit(PAYMENT_MONEY_CAP + 1).get();
  const [onlineRows, refundedPayments, combinedReturns] = await Promise.all([
    between(COLLECTIONS.paymentRefunds(), "createdAt"),
    between(COLLECTIONS.payments(), "refundedAt"),
    between(COLLECTIONS.combinedManualReturns(), "returnedAt"),
  ]);
  for (const snap of [onlineRows, refundedPayments, combinedReturns]) assertWithinCap(snap.size);

  const mine = (d: { tenantId?: string; studioId?: string | null } | undefined) => d?.tenantId === tenantId && studioOf(d, studioId) === studioId;
  const out: RefundPaid[] = [];

  // Online and store refunds: one ledger row per refund, so two part refunds stay on their own days.
  const rows = onlineRows.docs.map((d) => d.data() as { paymentId: string; amountPaise: number; createdAt: string }).filter((r) => inPeriod(r.createdAt, period));
  const ids = [...new Set(rows.map((r) => r.paymentId))];
  const payments = new Map<string, Payment>();
  for (let i = 0; i < ids.length; i += 300) {
    const snaps = await db.getAll(...ids.slice(i, i + 300).map((id) => db.collection(COLLECTIONS.payments()).doc(id)));
    for (const s of snaps) if (s.exists) payments.set(s.id, s.data() as Payment);
  }
  for (const r of rows) {
    const p = payments.get(r.paymentId);
    if (p && mine(p)) out.push({ paymentId: r.paymentId, method: p.method, amountPaise: r.amountPaise, at: r.createdAt });
  }

  // Money returned by hand, and online refunds from before the ledger existed, live on the payment itself.
  for (const doc of refundedPayments.docs) {
    const p = doc.data() as Payment;
    if (!mine(p) || !inPeriod(p.refundedAt, period) || !p.refundAmount) continue;
    if (p.method === "razorpay_payment_link" || p.targetType === "store") {
      const ledger = await db.collection(COLLECTIONS.paymentRefunds()).where("paymentId", "==", doc.id).limit(1).get();
      if (!ledger.empty) continue;
    }
    out.push({ paymentId: doc.id, method: p.method, amountPaise: p.refundAmount, at: p.refundedAt! });
  }

  // Part-paid receipts returned after a cancelled combined booking have no payment record of their own.
  for (const doc of combinedReturns.docs) {
    const r = doc.data() as { tenantId?: string; studioId?: string; entryKey: string; method: Payment["method"]; amountPaise: number; returnedAt: string };
    if (!mine(r) || !r.entryKey.startsWith("receipts_") || !inPeriod(r.returnedAt, period)) continue;
    out.push({ paymentId: null, method: r.method, amountPaise: r.amountPaise, at: r.returnedAt });
  }
  return out.sort((a, b) => b.at.localeCompare(a.at));
}

export function refundTotals(refunds: RefundPaid[]): { refundsPaidPaise: number; cashRefundsPaidPaise: number; refundsPaidCount: number } {
  const sum = (rows: RefundPaid[]) => rows.reduce((n, r) => n + r.amountPaise, 0);
  return { refundsPaidPaise: sum(refunds), cashRefundsPaidPaise: sum(refunds.filter((r) => r.method === "cash")), refundsPaidCount: refunds.length };
}
