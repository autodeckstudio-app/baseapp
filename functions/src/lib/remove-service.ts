// One service comes off a booking and the rest goes on (owner, 25 and 26 Dec 2026).
//  - The money comes from core/remove-service.ts: small work is free, longer work follows its own free time.
//  - The bill, the length, the bays, the day the car goes home and a free Club wash all follow in one transaction.
//  - Money that goes back waits for the admin's yes on the booking (serviceRefundWaiting), then uses the refund outbox.
import { CAR_IS_WITH_US } from "@autodeck/core";
import type { BayReservation, Booking, Invoice, Membership, Payment, RemovalTerms, Service, ServiceJob, ServiceRemoval, StudioConfig } from "@autodeck/core";
import { FieldValue, type DocumentReference, type Firestore, type Transaction } from "firebase-admin/firestore";
import { HttpsError } from "firebase-functions/v2/https";
import type { AuthorizedUser } from "@autodeck/auth";
import {
  carStay, inWorkOrder, planStages, removalProblem, removalTerms, reservationsFromPlan, splitRemovalRefund, stayDays, TURNOVER_BUFFER_MINUTES, visitStages,
} from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { writeAuditLog } from "../middleware/audit.js";
import { readBayOccupancy } from "./bay-occupancy.js";
import { BAY_RESERVATIONS, releaseReservations } from "./bay-reservations.js";
import { runCapacityTransaction, writeBayTypeLocks } from "./bay-type-lock.js";
import { closeOpenPayments, isOpenOnline, readOpenPayments, writeClosedPayment } from "./close-open-payments.js";
import { readCombinedFunding } from "./combined-return.js";
import { prepareJobInvoice } from "./job-invoice.js";
import { Shelf, shelfServices } from "./product-stock.js";
import { applyReserveInTx, planReserveInTx, type ReservePlan } from "./refund-outbox.js";
import { computeScheduleEnd, utcToLocalDate, utcToLocalTime } from "./schedule.js";

const fail = (message: string): never => { throw new HttpsError("failed-precondition", message); };
type Line = NonNullable<Booking["lines"]>[number];

export interface RemoveAsk {
  bookingId: string;
  serviceId: string;
  feeAction: "charge" | "waive";
  expected?: { feePaise: number; refundPaise: number; totalPaise: number } | undefined;
  /** The customer's own record, when the customer asks. */
  customerId: string | null;
}
export type RemovalAnswer = Pick<RemovalTerms, "serviceId" | "name" | "pricePaise" | "free" | "freeUntilMs" | "feePaise" | "refundPaise" | "totalPaise" | "duePaise"> & { removalId?: string };
const answer = ({ after: _after, ...t }: RemovalTerms): RemovalAnswer => t;

/** What the visit holds now: money kept, and any open online payment. Desk money and older payment kinds are settled by the Office. */
async function readMoney(tx: Transaction, db: Firestore, b: Booking, job: ServiceJob) {
  if (b.combinedPayment) {
    const f = await readCombinedFunding(db, tx, b, true, true);
    if (f.funding.some((x) => x.method !== "razorpay_payment_link")) fail("Money was taken at the desk for this booking. Settle it at the desk first.");
    return { paidPaise: f.paidPaise, open: f.openPayments, online: f.funding.map((x) => ({ paymentId: x.key, keptPaise: x.capturedPaise, advance: x.advance })) };
  }
  if (job.offlineSettlement || b.advancePaidAt || b.paymentStatus !== "unpaid") fail("This booking was paid in an older way. Settle it with the Office first.");
  const [byBooking, byJob] = [await tx.get(db.collection(COLLECTIONS.payments()).where("bookingId", "==", b.id).limit(21)), await tx.get(db.collection(COLLECTIONS.payments()).where("jobId", "==", job.id).limit(21))];
  const rows = [...new Map([...byBooking.docs, ...byJob.docs].map((d) => [d.id, d.data() as Payment])).values()].filter((p) => p.status !== "failed" && p.status !== "cancelled");
  if (rows.some((p) => !isOpenOnline(p))) fail("This booking was paid in an older way. Settle it with the Office first.");
  return { paidPaise: 0, open: rows, online: [] };
}

/** The bays and times of what stays. A visit in one bay just gets shorter. One in several bays is planned again from the same start; when that does not fit, the services that stay keep their own times. */
async function planBays(tx: Transaction, db: Firestore, b: Booking, job: ServiceJob, goneId: string, next: { serviceId: string; lines: Line[] }, services: Service[], config: StudioConfig, now: string) {
  const start = new Date(b.scheduledAt), minutes = next.lines.reduce((n, l) => n + l.durationMinutes, 0);
  const workEnd = (from: Date, m: number) => computeScheduleEnd(from, m, config.operatingHours, config.holidays, config.timezone);
  const held = b.bayReservationIds ?? [];
  if (!held.length) return { bayId: b.bayId, end: workEnd(start, minutes), minutes, locks: [] as DocumentReference[], release: [] as DocumentReference[], reservations: null as BayReservation[] | null };
  const ref = (id: string) => db.collection(BAY_RESERVATIONS).doc(id);
  const mine: BayReservation[] = [];
  for (const id of held) { const r = (await tx.get(ref(id))).data() as BayReservation | undefined; if (r?.status === "active") mine.push(r); }
  if (job.status === "PENDING_VEHICLE" && start.getTime() > Date.parse(now)) {
    const ordered = inWorkOrder(services), kinds = [...new Set(ordered.map((s) => s.requiredBayType))], bays = config.bays.filter((x) => x.active && kinds.includes(x.bayType));
    const { typeLocks, occupied } = await readBayOccupancy(tx, db, { tenantId: b.tenantId, studioId: b.studioId, bookingId: b.id, jobId: job.id, bays, date: b.scheduledDate, timezone: config.timezone });
    const main = ordered[0];
    const stages = kinds.length > 1 ? visitStages(ordered).flat() : main ? [{ serviceId: next.serviceId, kind: "main" as const, resource: main.requiredBayType, minutes, turnoverMinutes: TURNOVER_BUFFER_MINUTES, label: main.name }] : [];
    const plan = planStages({ startAt: start, stages, occupied, transferMinutes: 0, initialBayId: b.bayId, bays: bays.map((x) => ({ id: x.id, bayType: x.bayType, active: x.active })), workEnd });
    const first = plan?.[0], last = plan?.at(-1);
    if (plan && first && last) {
      const reservations = kinds.length < 2 ? [] : reservationsFromPlan(
        { arrivalAt: start.toISOString(), lines: plan.map((a) => ({ serviceId: a.serviceId, name: a.label, stages: [a], estimatedCompletionAt: a.endAt })), collectionEstimateAt: last.endAt },
        { tenantId: b.tenantId, studioId: b.studioId, bookingId: b.id, jobId: job.id, createdAt: now });
      return { bayId: first.bayId, end: new Date(last.endAt), minutes, locks: typeLocks, release: mine.filter((r) => !reservations.some((x) => x.id === r.id)).map((r) => ref(r.id)), reservations };
    }
  }
  const stay = mine.filter((r) => r.serviceId !== goneId).sort((x, y) => x.startAt.localeCompare(y.startAt)), first = stay[0], last = stay.at(-1);
  if (!first || !last) return fail("The bay times of this booking need a look. Move the booking first, then take the service off.");
  return { bayId: job.status === "PENDING_VEHICLE" ? first.bayId : b.bayId, end: new Date(last.endAt), minutes, locks: [], release: mine.filter((r) => r.serviceId === goneId).map((r) => ref(r.id)), reservations: stay };
}

async function run(tx: Transaction, db: Firestore, user: AuthorizedUser, ask: RemoveAsk, preview: boolean, closed: readonly string[]): Promise<RemovalAnswer> {
  const by = ask.customerId ? "customer" as const : "admin" as const, ref = db.collection(COLLECTIONS.bookings()).doc(ask.bookingId);
  const b = (await tx.get(ref)).data() as (Booking & { quoteJourneyId?: string }) | undefined;
  if (!b) throw new HttpsError("not-found", "Booking not found.");
  if (b.tenantId !== user.claims.tenantId || (user.claims.studioId && user.claims.studioId !== b.studioId) || (ask.customerId && b.customerId !== ask.customerId)) throw new HttpsError("permission-denied", "This booking is not yours to change.");
  if (ask.customerId && b.droppedOffAt) return fail(CAR_IS_WITH_US);
  const jobs = await tx.get(db.collection(COLLECTIONS.jobs()).where("bookingId", "==", b.id).limit(2)), jobDoc = jobs.docs[0];
  if (jobs.size !== 1 || !jobDoc) return fail("This booking needs a look before it can change.");
  const job = jobDoc.data() as ServiceJob, nowMs = Date.now(), now = new Date(nowMs).toISOString();
  const already = b.serviceRemovals?.find((r) => r.serviceId === ask.serviceId);
  if (already) fail(`${already.name} is already off this booking.`);
  const problem = removalProblem(b, { by, jobStatus: job.status, joined: Boolean(job.visitId), nowMs });
  if (problem) fail(problem);
  if (job.additionalWorkDelta) fail("Extra work was added to this visit. Settle it first.");
  const saved = b.lines ?? [];
  if (!saved.some((l) => l.serviceId === ask.serviceId)) fail("That service is not on this booking.");
  // Older bookings did not save the kind of work, so the services are asked.
  const docs = await Promise.all(saved.map((l) => tx.get(db.collection(COLLECTIONS.services()).doc(l.serviceId))));
  const services = docs.map((d) => ({ ...(d.data() as Service), id: d.id }));
  if (docs.some((d) => !d.exists) || services.some((s) => s.tenantId !== b.tenantId)) fail("A service on this booking is no longer offered. Message us and we will change it for you.");
  const lines = saved.map((l, i): Line => (l.category ? l : { ...l, category: String(services[i]?.category ?? "") }));
  const money = await readMoney(tx, db, b, job);
  let terms: RemovalTerms, entries: ServiceRemoval["entries"];
  try {
    terms = removalTerms({ ...b, lines }, { serviceId: ask.serviceId, by: ask.feeAction === "waive" ? "autodeck" : "customer", paidPaise: money.paidPaise, scheduledAtMs: Date.parse(b.scheduledAt), nowMs });
    entries = splitRemovalRefund(money.online, terms.refundPaise);
  } catch { return fail("The price of this booking needs a look. Message us and we will change it for you."); }
  if (preview) return answer(terms);
  if (money.open.some((p) => !closed.includes(p.id))) fail("A payment was just started on this booking. Nothing is changed. Try again.");
  if (ask.expected && (ask.expected.feePaise !== terms.feePaise || ask.expected.refundPaise !== terms.refundPaise || ask.expected.totalPaise !== terms.totalPaise)) throw new HttpsError("aborted", "The amount changed. Check it again.");

  // Everything below is read before the first write.
  const config = (await tx.get(db.collection(COLLECTIONS.studioConfig()).doc(b.studioId))).data() as StudioConfig | undefined;
  if (!config || config.tenantId !== b.tenantId) return fail("Studio not found.");
  const next = terms.after, staying = services.filter((s) => s.id !== ask.serviceId);
  const shelf = await Shelf.read(tx, db, b.tenantId, shelfServices(b).filter((id) => id === ask.serviceId));
  const bays = await planBays(tx, db, b, job, ask.serviceId, next, staying, config, now);
  const washBack = ask.serviceId === b.serviceId && b.membershipWashUsed && b.membershipId ? await tx.get(db.collection(COLLECTIONS.memberships()).doc(b.membershipId)) : null;
  const bills = await tx.get(db.collection(COLLECTIONS.invoices()).where("jobId", "==", job.id).where("tenantId", "==", b.tenantId));
  const bill = bills.docs.find((d) => (d.data() as Invoice).status !== "void"), billed = bill?.data() as Invoice | undefined;
  // What was paid covers what stays, or nothing is left to pay but a free Club wash, which the team settles as usual.
  const paidStatus: Booking["paymentStatus"] = money.paidPaise === 0 || terms.totalPaise === 0 ? "unpaid" : terms.duePaise === 0 ? "paid" : "partial";
  const settlesNow = paidStatus === "paid" && b.paymentStatus !== "paid";
  const pb = next.breakdown, payment = next.payment;
  const settlement = payment?.choice === "advance20" && money.paidPaise > 0 && terms.totalPaise > 0
    ? { ...job.combinedSettlement, advancePaymentId: b.advancePaymentId ?? null, advanceCapturedPaise: payment.payNowPaise, balanceDuePaise: paidStatus === "paid" ? 0 : payment.balancePaise, settlementPaymentId: job.combinedSettlement?.settlementPaymentId ?? null, settledAt: job.combinedSettlement?.settledAt ?? (settlesNow ? now : null) }
    : null;
  const shared = { serviceId: next.serviceId, lines: next.lines, priceBreakdown: pb, totalAmount: terms.totalPaise, ...(payment ? { combinedPayment: payment } : {}), paymentStatus: paidStatus, updatedAt: now };
  // The advance alone now covers the bill: the bill is made here, because no other payment will come to make it. Last read of all.
  const fresh = settlesNow && !bill && b.advancePaymentId ? await prepareJobInvoice(db, tx, { ...job, ...shared }, b.advancePaymentId) : null;

  const removalId = `off_${(b.serviceRemovals?.length ?? 0) + 1}`, waits = terms.refundPaise > 0;
  const removal: ServiceRemoval = {
    id: removalId, serviceId: ask.serviceId, name: terms.name, pricePaise: terms.pricePaise, feePaise: terms.feePaise, refundPaise: terms.refundPaise, entries,
    status: waits ? "awaiting_admin" : "none", removedAt: now, removedBy: by, approvedBy: null, approvedAt: null,
  };
  const endDate = utcToLocalDate(bays.end, config.timezone), stay = carStay(stayDays(staying), b.scheduledDate, endDate, config);
  const ends = { estimatedEndAt: bays.end.toISOString(), estimatedEndDate: endDate };
  const goesHome = { stay: stay ?? FieldValue.delete() };
  const plan = bays.reservations ? { bayReservationIds: bays.reservations.map((r) => r.id) } : {};
  tx.update(ref, {
    ...shared, ...ends, ...goesHome, ...plan, bayId: bays.bayId, estimatedEndTime: utcToLocalTime(bays.end, config.timezone), durationMinutes: bays.minutes,
    cancelCategories: next.lines.map((l) => l.category).filter(Boolean), serviceRemovals: [...(b.serviceRemovals ?? []), removal],
    ...(waits ? { serviceRefundWaiting: true } : {}),
    ...(ask.serviceId === b.serviceId ? { membershipWashUsed: false, membershipDiscountApplied: false, membershipId: null } : {}),
  });
  tx.update(jobDoc.ref, {
    ...shared, ...goesHome, ...plan, bayId: bays.bayId, estimatedDurationMinutes: bays.minutes,
    // The team may have given the car its own finish time; that one stays.
    ...(job.estimatedEndAt === b.estimatedEndAt ? ends : {}),
    ...(bays.reservations ? { bayPlan: bays.reservations.map((r) => ({ serviceId: r.serviceId, bayId: r.bayId, startAt: r.startAt, endAt: r.endAt })) } : {}),
    ...(settlement ? { combinedSettlement: settlement } : job.combinedSettlement ? { combinedSettlement: FieldValue.delete() } : {}),
    ...(ask.serviceId === b.serviceId && job.membershipWashUsed ? { membershipWashUsed: false } : {}),
    statusHistory: [...(job.statusHistory ?? []), { status: job.status, changedAt: now, changedBy: user.uid, notes: `${terms.name} taken off` }],
  });
  // Its product goes back on the shelf, and the order goes on without it.
  shelf.end({ id: b.id, shelf: (b.shelf ?? []).filter((id) => id === ask.serviceId), ...(b.order ? { order: { ...b.order, items: b.order.items.filter((x) => x.serviceId === ask.serviceId) } } : {}) }, now, terms.feePaise > 0);
  shelf.write(tx, now);
  if (b.shelf?.length) { const kept = b.shelf.filter((id) => id !== ask.serviceId); tx.update(ref, { shelf: kept }); tx.update(jobDoc.ref, { shelf: kept }); }
  if (b.order) { const items = b.order.items.filter((x) => x.serviceId !== ask.serviceId); tx.update(ref, { order: items.length ? { ...b.order, items } : FieldValue.delete() }); }
  for (const p of money.open) writeClosedPayment(tx, db, p, user, now);
  releaseReservations(tx, bays.release, user.uid, now);
  for (const r of bays.locks.length ? bays.reservations ?? [] : []) tx.set(db.collection(BAY_RESERVATIONS).doc(r.id), r);
  if (bays.locks.length) writeBayTypeLocks(tx, bays.locks, now);
  if (washBack?.exists) {
    const used = (washBack.data() as Membership).washesUsed, left = Math.max(0, used - 1);
    tx.update(washBack.ref, { washesUsed: left, updatedAt: now });
    writeAuditLog(tx, { action: "membership.wash_restored", entityType: "Membership", entityId: washBack.id, user, studioId: b.studioId, before: { washesUsed: used }, after: { washesUsed: left, reason: "Service taken off the booking" } });
  }
  if (fresh && !fresh.existing) {
    tx.set(fresh.invoiceRef, fresh.invoice);
    tx.update(db.collection(COLLECTIONS.payments()).doc(b.advancePaymentId as string), { invoiceId: fresh.invoiceRef.id, updatedAt: now });
    writeAuditLog(tx, { action: "invoice.issued", entityType: "Invoice", entityId: fresh.invoiceRef.id, user, studioId: b.studioId, after: { invoiceNumber: fresh.invoice.invoiceNumber, total: fresh.invoice.total, status: "issued" } });
  }
  if (bill && billed) {
    const back = (billed.refundedPaise ?? 0) + terms.refundPaise, removedLines = [...(billed.removedLines ?? []), { serviceId: ask.serviceId, name: terms.name, amountPaise: terms.refundPaise, at: now }];
    tx.update(bill.ref, { refundedPaise: back, removedLines, updatedAt: now, ...(back === billed.total && back > 0 ? { status: "void", voidedAt: now, voidedReason: `Refunded: ${terms.name} taken off` } : {}) });
  }
  writeAuditLog(tx, {
    action: "booking.service_removed", entityType: "Booking", entityId: b.id, user, studioId: b.studioId,
    before: { serviceId: b.serviceId, totalAmount: b.totalAmount }, after: { removalId, serviceName: terms.name, feePaise: terms.feePaise, refundPaise: terms.refundPaise, totalAmount: terms.totalPaise, by, waived: ask.feeAction === "waive" }, metadata: { customerId: b.customerId },
  });
  return { ...answer(terms), removalId };
}

export async function removeService(db: Firestore, user: AuthorizedUser, ask: RemoveAsk, preview: boolean): Promise<RemovalAnswer> {
  // Every rule is checked before a payment link is closed, then again inside the transaction that writes.
  const shown = await db.runTransaction((tx) => run(tx, db, user, ask, true, []), { readOnly: true });
  if (preview) return shown;
  const closed = await closeOpenPayments(await readOpenPayments(db, ask.bookingId));
  return runCapacityTransaction(db, (tx) => run(tx, db, user, ask, false, closed));
}

/** The admin says yes: the money is reserved to go back the way it was paid. A refund the bank refused can be sent again here. */
export async function approveRemovalRefund(db: Firestore, user: AuthorizedUser, i: { bookingId: string; removalId: string }): Promise<{ requestIds: string[] }> {
  return db.runTransaction(async (tx) => {
    const ref = db.collection(COLLECTIONS.bookings()).doc(i.bookingId), b = (await tx.get(ref)).data() as Booking | undefined;
    if (!b) throw new HttpsError("not-found", "Booking not found.");
    if (b.tenantId !== user.claims.tenantId || (user.claims.studioId && user.claims.studioId !== b.studioId)) throw new HttpsError("permission-denied", "This booking is not yours to change.");
    const removal = b.serviceRemovals?.find((r) => r.id === i.removalId);
    if (!removal || removal.status === "none") return fail("There is no refund to send for this service.");
    if (removal.status === "returned") return { requestIds: [] };
    const reserves: { paymentId: string; plan: Extract<ReservePlan, { ok: true }> }[] = [];
    for (const e of removal.entries) {
      if (e.returnedPaise > 0) continue;
      if (e.requestId && (await tx.get(db.collection(COLLECTIONS.refundRequests()).doc(e.requestId))).data()?.["status"] !== "failed") continue;
      const payment = (await tx.get(db.collection(COLLECTIONS.payments()).doc(e.paymentId))).data() as Payment | undefined;
      if (!payment) return fail("The payment for this refund was not found.");
      const plan = await planReserveInTx(tx, db, { payment, amountPaise: e.returnPaise, reason: removal.serviceId.startsWith("price:") ? `Lower price: ${removal.name}` : `${removal.name} taken off the booking`, createdBy: user.uid, expectedBookingId: b.id, expectedJobId: payment.jobId, serviceRemovalId: removal.id });
      if (!plan.ok) return fail(plan.code === "conflict" ? "An earlier refund for this booking is still on its way. Try again when it has arrived." : plan.reason);
      reserves.push({ paymentId: e.paymentId, plan });
    }
    if (!reserves.length) return fail("This refund is already on its way.");
    for (const r of reserves) applyReserveInTx(tx, r.plan);
    const now = new Date().toISOString(), requestIds = reserves.map((r) => r.plan.request.id);
    const serviceRemovals = (b.serviceRemovals ?? []).map((r): ServiceRemoval => (r.id !== removal.id ? r : {
      ...r, status: "approved", approvedBy: user.uid, approvedAt: now, entries: r.entries.map((e) => ({ ...e, requestId: reserves.find((x) => x.paymentId === e.paymentId)?.plan.request.id ?? e.requestId })),
    }));
    tx.update(ref, { serviceRemovals, serviceRefundWaiting: serviceRemovals.some((r) => r.status === "awaiting_admin"), updatedAt: now });
    writeAuditLog(tx, { action: "booking.service_refund_approved", entityType: "Booking", entityId: b.id, user, studioId: b.studioId, after: { removalId: removal.id, refundPaise: removal.refundPaise, requestIds }, metadata: { customerId: b.customerId } });
    return { requestIds };
  });
}
