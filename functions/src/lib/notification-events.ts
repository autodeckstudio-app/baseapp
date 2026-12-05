import{jobDelayNotification}from'./job-delay-notification.js';
import{visitScheduleNotification}from'./visit-schedule-notification.js';
import {visitIntakeNotification} from './visit-intake-notification.js';
import {visitNotification} from './visit-notification.js';
// Maps an AuditLog entry to a customer-facing Notification, or null if the
// action has no customer notification (Phase 2C architecture: AuditLog is
// the sole authoritative event source - no second event bus, no invented
// AuditActions). Reads the referenced entity to resolve the recipient
// (customerId) and to build a concise, human-readable title/body - the
// AuditLog payload alone does not reliably carry the recipient or display
// context needed for a notification.
//
// Entity references are resolved DOWN to what the customer app can actually
// navigate to: job- and payment-sourced events resolve to their owning
// Booking (the customer app has no standalone job/payment detail screen).
import type { Firestore } from "firebase-admin/firestore";
import type {
  AuditLog,
  Booking,
  ServiceJob,
  Payment,
  Invoice,
  Membership,
  Vehicle,
  ApprovalRequest,
  NotificationType,
  NotificationEntityType,
} from "@autodeck/core";
import { isBookingMissed } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";

export interface NotificationDraft {
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  entityType: NotificationEntityType | null;
  entityId: string | null;
  // When set, used as the notification document id so a retried source event cannot create a second one.
  dedupeKey?: string;
}

function formatTimeIST(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

function formatDateIST(iso: string): string {
  return new Date(iso).toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
  });
}

function cap(t: string): string {
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : t;
}

function formatPaise(paise: number): string {
  return `\u20b9${Math.round(paise / 100).toLocaleString("en-IN")}`;
}


/** "Sat, 11 Oct at 4:30 pm" in the studio's configured timezone. */
function formatDateTimeTz(iso: string, timeZone: string): string {
  const d = new Date(iso);
  const date = d.toLocaleDateString("en-IN", { timeZone, weekday: "short", day: "numeric", month: "short" });
  const time = d.toLocaleTimeString("en-IN", { timeZone, hour: "2-digit", minute: "2-digit", hour12: true });
  return `${date} at ${time}`;
}

async function studioTimezone(db: Firestore, studioId: string): Promise<string> {
  try {
    const snap = await db.collection(COLLECTIONS.studioConfig()).doc(studioId).get();
    const tz = (snap.data() as { timezone?: string } | undefined)?.timezone;
    return tz || "Asia/Kolkata";
  } catch {
    return "Asia/Kolkata";
  }
}

interface PickupRequestForNotification {
  bookingId: string;
  customerId: string;
  studioId: string;
  kind: "pickup" | "drop" | "both";
  status: string;
  staffNote: string;
  agreedPickupAt: string | null;
  agreedDropAt: string | null;
}

async function vehicleLabel(db: Firestore, vehicleId: string): Promise<string> {
  const snap = await db.collection(COLLECTIONS.vehicles()).doc(vehicleId).get();
  if (!snap.exists) return "vehicle";
  const v = snap.data() as Vehicle;
  return v.model || v.make || "vehicle";
}

export async function buildNotification(
  db: Firestore,
  log: AuditLog,
): Promise<NotificationDraft | null> {
  switch (log.action) {
    case "visit.intakePrepared":
    case "visit.intakeOffered":
      return visitIntakeNotification(db,log);
    case "booking.created":
    case "booking.confirmed": {
      const booking = (await db.collection(COLLECTIONS.bookings()).doc(log.entityId).get()).data() as
        | Booking
        | undefined;
      if (!booking) return null;
      // A held online booking is not confirmed yet: it is confirmed (and notified) when the payment lands.
      if (log.action === "booking.created" && booking.status === "PENDING") return null;
      const vehicle = await vehicleLabel(db, booking.vehicleId);
      const paidOnline = log.action === "booking.confirmed";
      return {
        userId: booking.customerId,
        type: "booking_confirmed",
        title: paidOnline ? "Booking confirmed" : "You are booked",
        body: `${cap(vehicle)}, ${formatDateIST(booking.scheduledAt)} at ${formatTimeIST(booking.scheduledAt)}.${paidOnline ? " Payment received." : " We will have the bay ready."}`,
        entityType: "Booking",
        entityId: booking.id,
        dedupeKey: `booking-confirmed-${booking.id}`,
      };
    }

    case "booking.expired": {
      const booking = (await db.collection(COLLECTIONS.bookings()).doc(log.entityId).get()).data() as
        | Booking
        | undefined;
      if (!booking) return null;
      const vehicle = await vehicleLabel(db, booking.vehicleId);
      return {
        userId: booking.customerId,
        type: "booking_cancelled",
        title: "Slot released",
        body: `Payment for your ${vehicle} booking was not completed in 15 minutes, so we released the slot. Book again whenever you like.`,
        entityType: "Booking",
        entityId: booking.id,
        dedupeKey: `booking-expired-${booking.id}`,
      };
    }

    case "booking.cancelled": {
      const booking = (await db.collection(COLLECTIONS.bookings()).doc(log.entityId).get()).data() as
        | Booking
        | undefined;
      if (!booking) return null;
      const vehicle = await vehicleLabel(db, booking.vehicleId);
      return {
        userId: booking.customerId,
        type: "booking_cancelled",
        title: log.metadata?.["autoCancelled"] ? "We missed you today" : Number(log.after?.["refundedPaise"] ?? 0) > 0 ? "Booking cancelled, refund started" : "Booking cancelled",
        body: log.metadata?.["autoCancelled"] ? `Your ${vehicle} did not make it in, so we released the slot. Pick a new time whenever you like.` : Number(log.after?.["refundedPaise"] ?? 0) > 0 ? `Your ${vehicle} booking is cancelled. ${formatPaise(Number(log.after?.["refundedPaise"]))} will reach your original payment method in 5-7 working days.` : `Your ${vehicle} booking is cancelled. Rebook whenever it suits you.`,
        dedupeKey: `booking-cancelled-${booking.id}`,
        entityType: "Booking",
        entityId: booking.id,
      };
    }

    case "quote.draft_sent":
    case "booking.quote_approved_by_office":
    case "booking.quote_declined": {
      const booking = (await db.collection(COLLECTIONS.bookings()).doc(log.entityId).get()).data() as Booking | undefined;
      if (!booking) return null;
      const vehicle = await vehicleLabel(db, booking.vehicleId);
      const [type, title, body]: [NotificationType, string, string] =
        log.action === "quote.draft_sent" ? ["quote_ready", "Your price is ready", `We checked your ${vehicle}. Open the price to see the work and say yes or no. Work starts only after you say yes.`]
        : log.action === "booking.quote_approved_by_office" ? ["quote_approved", "Work is approved", `As agreed with our office, we will start the work on your ${vehicle}.`]
        : ["quote_declined", "Please collect your car", `You said no to the price for your ${vehicle}. No work was done. Your car is ready to collect.`];
      return { userId: booking.customerId, type, title, body, entityType: "Booking", entityId: booking.id };
    }

    case "customer.message_sent": {
      const text = String(log.metadata?.["text"] ?? "").trim();
      return text ? { userId: log.entityId, type: "office_message", title: "Message from AutoDeck", body: text, entityType: "Message", entityId: log.id } : null;
    }

    case "booking.missed": {
      const booking = (await db.collection(COLLECTIONS.bookings()).doc(log.entityId).get()).data() as
        | Booking
        | undefined;
      // Skip if the customer already rescheduled or cancelled before this was processed.
      if (!booking || !isBookingMissed(booking) || (log.metadata?.["scheduledAt"] && log.metadata["scheduledAt"] !== booking.scheduledAt)) return null;
      const vehicle = await vehicleLabel(db, booking.vehicleId);
      return {
        userId: booking.customerId,
        type: "booking_missed",
        title: "We missed you",
        body: `Your ${vehicle} slot on ${formatDateIST(booking.scheduledAt)} went unused. Pick a new time when you are ready.`,
        entityType: "Booking",
        entityId: booking.id,
      };
    }

    case "booking.rescheduled": {
      const booking = (await db.collection(COLLECTIONS.bookings()).doc(log.entityId).get()).data() as
        | Booking
        | undefined;
      if (!booking) return null;
      if(booking.visitId)return visitScheduleNotification(db,booking,log.after?.["visitRevision"],log.after?.["visitId"]);
      const vehicle = await vehicleLabel(db, booking.vehicleId);
      return {
        userId: booking.customerId,
        type: "booking_rescheduled",
        title: "New time confirmed",
        body: `${cap(vehicle)} is now booked for ${formatDateIST(booking.scheduledAt)} at ${formatTimeIST(booking.scheduledAt)}.`,
        entityType: "Booking",
        entityId: booking.id,
      };
    }

    case "job.delay_reported": return jobDelayNotification(db,log);

    case "job.status_advanced": {
      const nextStatus = (log.after?.["status"] as string | undefined) ?? null;
      // Owner-approved quiet job updates: all stages remain in the app,
      // only ready status notifies. Delay needs its own customer-time source.
      if (nextStatus !== "READY_FOR_DELIVERY") return null;

      const job = (await db.collection(COLLECTIONS.jobs()).doc(log.entityId).get()).data() as
        | ServiceJob
        | undefined;
      if (!job) return null;
      const vehicle = await vehicleLabel(db, job.vehicleId);
      if(job.visitId)return visitNotification(db,job,nextStatus!,cap(vehicle));

      return {
        userId: job.customerId,
        type: "job_completed",
        title: "Ready for you",
        body: `${cap(vehicle)} is ready. Come collect it.`,
        entityType: job.bookingId ? "Booking" : null,
        entityId: job.bookingId,
      };
    }

    case "payment.completed":
    case "payment.failed": {
      const payment = (await db.collection(COLLECTIONS.payments()).doc(log.entityId).get()).data() as
        | Payment
        | undefined;
      if (!payment) return null;

      const type: NotificationType = log.action === "payment.completed" ? "payment_successful" : "payment_failed";
      const title =
        log.action === "payment.completed"
          ? payment.targetType === "membership" ? "You are in" : "Payment received"
          : "Payment did not go through";
      const amount = formatPaise(payment.amount);
      const body =
        log.action === "payment.completed"
          ? payment.targetType === "membership"
            ? `${amount} received. Welcome to the AutoDeck membership.`
            : `${amount} received. Thank you.`
          : payment.targetType === "membership"
            ? `Your ${amount} membership payment did not complete. Please try again, or ask us at the studio.`
            : `Your ${amount} payment did not complete. Please try again, or ask us at the studio.`;

      let entityType: NotificationEntityType | null = null;
      let entityId: string | null = null;
      if (payment.targetType === "membership" && payment.membershipId) {
        entityType = "Membership";
        entityId = payment.membershipId;
      } else if (payment.jobId) {
        const job = (await db.collection(COLLECTIONS.jobs()).doc(payment.jobId).get()).data() as
          | ServiceJob
          | undefined;
        if (job?.bookingId) {
          entityType = "Booking";
          entityId = job.bookingId;
        }
      }

      return { userId: payment.customerId, type, title, body, entityType, entityId };
    }

    case "invoice.issued": {
      const invoice = (await db.collection(COLLECTIONS.invoices()).doc(log.entityId).get()).data() as
        | Invoice
        | undefined;
      if (!invoice) return null;
      return {
        userId: invoice.customerId,
        type: "invoice_issued",
        title: "Your bill is ready",
        body: `${invoice.invoiceNumber}, ${formatPaise(invoice.total)}. Tap to view.`,
        entityType: "Invoice",
        entityId: invoice.id,
        dedupeKey: `invoice-issued-${invoice.id}`,
      };
    }

    case "membership.activated": {
      const membership = (await db.collection(COLLECTIONS.memberships()).doc(log.entityId).get()).data() as
        | Membership
        | undefined;
      if (!membership) return null;
      return {
        userId: membership.customerId,
        type: "membership_activated",
        title: `Welcome to ${cap(membership.tier)}`,
        body: `Your ${cap(membership.tier)} membership is active.`,
        entityType: "Membership",
        entityId: membership.id,
      };
    }

    case "membership.expired": {
      const membership = (await db.collection(COLLECTIONS.memberships()).doc(log.entityId).get()).data() as
        | Membership
        | undefined;
      if (!membership) return null;
      return {
        userId: membership.customerId,
        type: "membership_expired",
        title: `${cap(membership.tier)} has ended`,
        body: "Renew to keep your member benefits.",
        entityType: "Membership",
        entityId: membership.id,
      };
    }

    case "job.price_overridden": {
      const job = (await db.collection(COLLECTIONS.jobs()).doc(log.entityId).get()).data() as
        | ServiceJob
        | undefined;
      if (!job) return null;
      const before = Number(log.before?.["totalAmount"] ?? 0);
      const after = Number(log.after?.["totalAmount"] ?? job.totalAmount);
      const vehicle = await vehicleLabel(db, job.vehicleId);
      const paid = Number(log.metadata?.["paidPaise"] ?? 0);
      const body = paid > 0
        ? `The new total for your ${vehicle} is ${formatPaise(after)}. You have paid ${formatPaise(paid)}; the balance is due at pickup.`
        : `The total for your ${vehicle} is now ${formatPaise(after)} (was ${formatPaise(before)}).`;
      return {
        userId: job.customerId,
        type: "price_changed",
        title: "Price updated",
        body,
        entityType: job.bookingId ? "Booking" : null,
        entityId: job.bookingId,
      };
    }

    case "approval.created": {
      const approval = (await db.collection(COLLECTIONS.approvals()).doc(log.entityId).get()).data() as
        | ApprovalRequest
        | undefined;
      if (!approval) return null;
      const vehicle = await vehicleLabel(db, approval.vehicleId);
      if (approval.kind === "price_raise") {
        return {
          userId: approval.customerId,
          type: "approval_requested",
          title: "Price update needs your OK",
          body: `The studio asks ${formatPaise(approval.priceImpact)} more for your ${vehicle} (new total ${formatPaise(approval.newTotal)}). It applies only if you approve it here.`,
          entityType: "Approval",
          entityId: approval.id,
        };
      }
      return {
        userId: approval.customerId,
        type: "approval_requested",
        title: "Quick approval needed",
        body: `The studio suggests ${approval.serviceName} for your ${vehicle}, ${formatPaise(approval.priceImpact)} extra. It only goes ahead if you approve it in the app.`,
        entityType: "Approval",
        entityId: approval.id,
      };
    }

    case "approval.approved": {
      const approval = (await db.collection(COLLECTIONS.approvals()).doc(log.entityId).get()).data() as
        | ApprovalRequest
        | undefined;
      if (!approval) return null;
      if (approval.kind === "price_raise") {
        return {
          userId: approval.customerId,
          type: "approval_approved",
          title: "New total confirmed",
          body: `Your new total is ${formatPaise(approval.newTotal)}. The balance is due at pickup.`,
          entityType: "Approval",
          entityId: approval.id,
        };
      }
      return {
        userId: approval.customerId,
        type: "approval_approved",
        title: "Approved",
        body: `${approval.serviceName} is added. New total ${formatPaise(approval.newTotal)}.`,
        entityType: "Approval",
        entityId: approval.id,
      };
    }

    case "approval.rejected": {
      const approval = (await db.collection(COLLECTIONS.approvals()).doc(log.entityId).get()).data() as
        | ApprovalRequest
        | undefined;
      if (!approval) return null;
      if (approval.kind === "price_raise") {
        return {
          userId: approval.customerId,
          type: "approval_rejected",
          title: "Price unchanged",
          body: `Your total stays ${formatPaise(approval.originalAmount)}, as agreed before.`,
          entityType: "Approval",
          entityId: approval.id,
        };
      }
      return {
        userId: approval.customerId,
        type: "approval_rejected",
        title: "Noted",
        body: `We will skip ${approval.serviceName} and carry on with the rest.`,
        entityType: "Approval",
        entityId: approval.id,
      };
    }

    case "pickup.updated": {
      const req = (await db.collection(COLLECTIONS.pickupRequests()).doc(log.entityId).get()).data() as
        | PickupRequestForNotification
        | undefined;
      if (!req) return null;
      const next = (log.after?.["status"] as string | undefined) ?? req.status;
      if (next !== "CONFIRMED" && next !== "DECLINED") return null;

      const tz = await studioTimezone(db, req.studioId);
      const wantsPickup = req.kind === "pickup" || req.kind === "both";
      const wantsDrop = req.kind === "drop" || req.kind === "both";
      const pickupAt = req.agreedPickupAt ? formatDateTimeTz(req.agreedPickupAt, tz) : null;
      const dropAt = req.agreedDropAt ? formatDateTimeTz(req.agreedDropAt, tz) : null;

      if (next === "CONFIRMED") {
        const parts: string[] = [];
        if (wantsPickup) parts.push(pickupAt ? `Your pickup is confirmed for ${pickupAt}.` : "Your pickup is confirmed.");
        if (wantsDrop) parts.push(dropAt ? `Your dropoff is confirmed for ${dropAt}.` : "Your dropoff is confirmed.");
        return {
          userId: req.customerId,
          type: "pickup_confirmed",
          title: wantsPickup && wantsDrop ? "Pickup and drop confirmed" : wantsPickup ? "Pickup confirmed" : "Drop confirmed",
          body: parts.join(" "),
          entityType: "Booking",
          entityId: req.bookingId,
        };
      }

      const what = wantsPickup && wantsDrop ? "pickup and dropoff" : wantsPickup ? "pickup" : "dropoff";
      return {
        userId: req.customerId,
        type: "pickup_declined",
        title: "Pickup not available",
        body: `We could not take your ${what} request this time.${req.staffNote ? ` ${req.staffNote}` : ""} Choose another time?`,
        entityType: "Booking",
        entityId: req.bookingId,
      };
    }

    default:
      return null;
  }
}

/** Staff-facing alerts: one draft per active admin on the tenant. Price edits
 * alert the office on every change (owner decision, 5 Dec 2026). Returns []
 * for actions with no staff alert. */
export async function buildStaffAlerts(
  db: Firestore,
  log: AuditLog,
): Promise<NotificationDraft[]> {
  let title: string;
  let body: string;
  let entityType: NotificationEntityType | null = null;
  let entityId: string | null = null;

  if (log.action === "job.price_overridden") {
    const before = Number(log.before?.["totalAmount"] ?? 0);
    const after = Number(log.after?.["totalAmount"] ?? 0);
    const who = log.performedByName ?? log.performedBy;
    const reason = String(log.metadata?.["reason"] ?? "").trim();
    const mode = log.metadata?.["mode"] === "raise_after_partial_payment" ? "raise after part payment" : "price edit";
    title = `Price changed: ${formatPaise(before)} to ${formatPaise(after)}`;
    body = `${who} made a ${mode} on job ${log.entityId.slice(0, 8)}.${reason ? ` Reason: ${reason}.` : ""}`;
    entityType = "Job";
    entityId = log.entityId;
  } else if (log.action === "approval.created") {
    const approval = (await db.collection(COLLECTIONS.approvals()).doc(log.entityId).get()).data() as
      | ApprovalRequest
      | undefined;
    if (!approval || approval.kind !== "price_raise") return [];
    const who = log.performedByName ?? log.performedBy;
    title = `Price raise waiting on customer: ${formatPaise(approval.originalAmount)} to ${formatPaise(approval.newTotal)}`;
    body = `${who} asked the customer to approve a higher total on job ${approval.jobId.slice(0, 8)}.`;
    entityType = "Job";
    entityId = approval.jobId;
  } else {
    return [];
  }

  const staff = await db
    .collection(COLLECTIONS.employees())
    .where("tenantId", "==", log.tenantId)
    .where("role", "==", "admin")
    .where("active", "==", true)
    .limit(50)
    .get();
  const uids = [...new Set(staff.docs.map((d) => String((d.data() as { authUid?: unknown }).authUid ?? "")).filter((u) => u.length > 0))];
  return uids.map((uid) => ({
    userId: uid,
    type: "price_alert_staff" as NotificationDraft["type"],
    title,
    body,
    entityType,
    entityId,
    dedupeKey: `${log.id}-staff-${uid}`,
  }));
}
