// Shared cancel rules for cancelBooking, adminCancelBooking and the close-time auto-cancel.
// Pure arithmetic first (unit tested), then the transaction helpers: every read happens in readCancelReads,
// every write in writeCancelRestores, so callers keep Firestore's reads-before-writes rule.
import { activeReservationRefsForBooking, releaseReservations } from "./bay-reservations.js";
import type { Firestore, Transaction, DocumentReference, DocumentSnapshot } from "firebase-admin/firestore";
import { creditAfter, giftExpiryAfterOurCancel, orderEndChargePaise, settle, type Booking, type Gift, type Membership } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import type { AuthorizedUser } from "@autodeck/auth";
import { writeAuditLog } from "../middleware/audit.js";
import { Shelf, shelfServices } from "./product-stock.js";

export interface RefundPlan {
  /** Paise the customer paid in total. */
  paidPaise: number;
  /** Fee actually charged: never more than was paid when money was taken. Zero when waived. */
  feePaise: number;
  /** Paise sent back. Floor 0, never above paid. */
  refundPaise: number;
  feeStatus: "none" | "withheld" | "waived";
}

/** Charge and refund for a cancel. Never more than they paid, so an unpaid booking costs nothing. */
export function planRefund(i: { paidPaise: number; feePaise: number; waive: boolean }): RefundPlan {
  const paidPaise = Math.max(0, Math.round(i.paidPaise)), due = settle(paidPaise, i.feePaise);
  if (i.waive || due.chargePaise === 0) return { paidPaise, feePaise: 0, refundPaise: paidPaise, feeStatus: due.chargePaise > 0 ? "waived" : "none" };
  return { paidPaise, feePaise: due.chargePaise, refundPaise: due.refundPaise, feeStatus: "withheld" };
}

export interface CancelReads {
  membership: { ref: DocumentReference; snap: DocumentSnapshot } | null;
  gift: { ref: DocumentReference; snap: DocumentSnapshot } | null;
  giftPayment: { ref: DocumentReference; snap: DocumentSnapshot } | null;
  pickup: { ref: DocumentReference; snap: DocumentSnapshot };
  pickupMembership: { ref: DocumentReference; snap: DocumentSnapshot } | null;
  /** The booking's active stage reservations (mixed-bay bookings only), released with the whole booking. */
  reservations?: DocumentReference[];
  /** The products this booking keeps or ordered. */
  shelf?: Shelf;
  /** Set for an order, so its page can close. */
  order?: DocumentReference;
}

export type HeldWork = Pick<CancelReads, "reservations" | "shelf" | "order">;
/** What the work itself holds: its stage reservations and its products. */
export async function readHeldWork(tx: Transaction, db: Firestore, booking: Booking, bookingId: string): Promise<HeldWork> {
  // Approved: a mixed-bay booking's stage reservations end with the booking. Read here, in every caller's read phase; a
  // single-bay booking has no bayReservationIds and adds no read.
  const reservations = booking.bayReservationIds?.length ? await activeReservationRefsForBooking(tx, db, bookingId) : [];
  const products = shelfServices(booking), shelf = products.length ? { shelf: await Shelf.read(tx, db, booking.tenantId, products) } : {};
  return { reservations, ...shelf, ...(booking.order ? { order: db.collection(COLLECTIONS.bookings()).doc(bookingId) } : {}) };
}

export async function readCancelReads(tx: Transaction, db: Firestore, booking: Booking & { id?: string }, bookingId: string): Promise<CancelReads> {
  const read = async (ref: DocumentReference) => ({ ref, snap: await tx.get(ref) });
  const membership = booking.membershipId ? await read(db.collection(COLLECTIONS.memberships()).doc(booking.membershipId)) : null;
  const giftId = (booking as { giftId?: string }).giftId;
  const gift = giftId ? await read(db.collection(COLLECTIONS.gifts()).doc(giftId)) : null;
  // The original gift payment decides whether a cancelled booking may hand the gift back:
  // a refunded (or refund-marked) payment means the credit must stay dead.
  let giftPayment: CancelReads["giftPayment"] = null;
  if (gift?.snap.exists) {
    const pq = await tx.get(db.collection(COLLECTIONS.payments()).where("giftId", "==", giftId).limit(1));
    if (!pq.empty) giftPayment = { ref: pq.docs[0]!.ref, snap: pq.docs[0]! };
  }
  const pRef = db.collection(COLLECTIONS.pickupRequests()).doc(bookingId);
  const pSnap = await tx.get(pRef);
  const heldId = pSnap.exists ? (pSnap.data() as { memberMembershipId?: string | null }).memberMembershipId ?? null : null;
  const pickupMembership = heldId && heldId !== booking.membershipId
    ? await read(db.collection(COLLECTIONS.memberships()).doc(heldId))
    : null;
  return { membership, gift, giftPayment, pickup: { ref: pRef, snap: pSnap }, pickupMembership, ...(await readHeldWork(tx, db, booking, bookingId)) };
}

/** Frees it. `late`: the customer pays for a product we ordered, so Office is reminded if somebody else buys it. */
export function releaseHeldWork(tx: Transaction, reads: HeldWork, booking: Booking, bookingId: string, uid: string, now: string, late: boolean): void {
  releaseReservations(tx, reads.reservations ?? [], uid, now);
  // Unused products go back on the shelf by themselves (lib/product-stock.ts).
  reads.shelf?.end({ ...booking, id: bookingId }, now, late && orderEndChargePaise(booking, Date.parse(now)) > 0);
  reads.shelf?.write(tx, now);
  if (reads.order) tx.update(reads.order, { "order.step": "ended", shelf: [] });
}

/** Why a visit ended: inside its free time, late or missed, or because AutoDeck ended it. */
export type VisitEnd = "in_time" | "late" | "autodeck";
/** Office waives when it is our side; otherwise the clock decides. */
export const visitEnd = (feeAction: "charge" | "waive", free: boolean): VisitEnd => (feeAction === "waive" ? "autodeck" : free ? "in_time" : "late");

/**
 * Gives back everything a cancelled booking was holding: the membership wash, the member's free pickup, the redeemed gift,
 * and its stage reservations (no fee or refund logic is involved in that release).
 * A Club wash and a gift never cost money. A late or missed Club wash can count as used (creditAfter); a gift is never lost.
 * Closes any open pickup request. Each restore is tied to a stored marker on the booking/pickup/gift, so a second call changes nothing.
 */
export function writeCancelRestores(tx: Transaction, reads: CancelReads, booking: Booking, bookingId: string, user: AuthorizedUser, now: string, note: string, audit = true, end: VisitEnd = "in_time"): void {
  releaseHeldWork(tx, reads, booking, bookingId, user.uid, now, end === "late");
  const memberUpdates = new Map<string, { ref: DocumentReference; m: Membership; washes: number; pickups: number; late?: boolean }>();
  const bump = (ref: DocumentReference, snap: DocumentSnapshot | undefined) => {
    if (!snap?.exists) return null;
    const hit = memberUpdates.get(ref.id) ?? { ref, m: snap.data() as Membership, washes: 0, pickups: 0 };
    memberUpdates.set(ref.id, hit);
    return hit;
  };

  if (booking.membershipWashUsed && reads.membership) {
    const hit = bump(reads.membership.ref, reads.membership.snap);
    if (hit) {
      const credit = hit.m.creditsForgiven === undefined ? "back" : creditAfter({ by: end === "autodeck" ? "autodeck" : "customer", late: end === "late", lateBefore: hit.m.lateVisits ?? 0, rules: { creditsForgiven: hit.m.creditsForgiven } });
      if (credit !== "used") hit.washes += 1;
      else writeAuditLog(tx, { action: "membership.wash_counted_used", entityType: "Membership", entityId: hit.ref.id, user, studioId: booking.studioId, after: { bookingId, reason: note } });
      hit.late = credit !== "back";
    }
  }

  const p = reads.pickup.snap.exists ? (reads.pickup.snap.data() as { status?: string; memberMembershipId?: string | null }) : null;
  if (p && (p.status === "REQUESTED" || p.status === "CONFIRMED")) {
    const held = p.memberMembershipId ?? null;
    const src = held && held === booking.membershipId ? reads.membership : reads.pickupMembership;
    if (held && src) {
      const hit = bump(src.ref, src.snap);
      if (hit) hit.pickups += 1;
    }
    tx.update(reads.pickup.ref, { status: "DECLINED", staffNote: "Booking cancelled", memberMembershipId: null, feeBilled: false, updatedAt: now });
  }

  for (const { ref, m, washes, pickups, late } of memberUpdates.values()) {
    const patch: Record<string, unknown> = { updatedAt: now };
    if (washes) patch["washesUsed"] = Math.max(0, m.washesUsed - washes);
    if (pickups) patch["pickupsUsed"] = Math.max(0, (m.pickupsUsed ?? 0) - pickups);
    if (late) patch["lateVisits"] = (m.lateVisits ?? 0) + 1;
    tx.update(ref, patch);
    if (washes && audit) {
      writeAuditLog(tx, { action: "membership.wash_restored", entityType: "Membership", entityId: ref.id, user, studioId: booking.studioId, before: { washesUsed: m.washesUsed }, after: { washesUsed: Math.max(0, m.washesUsed - washes), reason: note } });
    }
  }

  const g = reads.gift;
  if (g?.snap.exists) {
    const gift = g.snap.data() as Gift;
    const pay = reads.giftPayment?.snap.exists
      ? (reads.giftPayment.snap.data() as { status?: string; refundedAt?: string | null; razorpayRefundId?: string | null })
      : null;
    const paymentRefunded = !!pay && (pay.status === "refunded" || !!pay.refundedAt || !!pay.razorpayRefundId);
    if (gift.status === "REDEEMED" && gift.bookingId === bookingId) {
      if (paymentRefunded) {
        // The money went back: the gift stays REFUNDED and is never revived by a cancel.
        tx.update(g.ref, { status: "REFUNDED", voidedAt: now, voidReason: "Payment refunded" });
        if (audit) writeAuditLog(tx, { action: "gift.restore_skipped", entityType: "Gift", entityId: g.ref.id, user, studioId: booking.studioId, after: { bookingId, reason: "payment_refunded" } });
      } else {
        tx.update(g.ref, { status: "ACTIVE", redeemedBy: null, redeemedAt: null, bookingId: null, ...(end === "late" ? { lateVisits: (gift.lateVisits ?? 0) + 1 } : {}), ...(end === "autodeck" ? { expiresAt: giftExpiryAfterOurCancel(gift, Date.parse(now)) } : {}) });
        if (audit) writeAuditLog(tx, { action: "gift.restored", entityType: "Gift", entityId: g.ref.id, user, studioId: booking.studioId, after: { bookingId, reason: note } });
      }
    }
  }
}
