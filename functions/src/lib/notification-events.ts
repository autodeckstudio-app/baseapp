import{jobDelayNotification}from'./job-delay-notification.js';
import { orderBookingWords, orderStepWords } from "./order-notification.js";
import{visitScheduleNotification}from'./visit-schedule-notification.js';
import { cancelMoneyText, joinedCancelNotification, moneyBackNotification, serviceRemovedNotification } from "./money-back-notification.js";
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
import { isClubSale } from "@autodeck/core";
import type { Firestore } from "firebase-admin/firestore";
import { getAuth } from "firebase-admin/auth";
import { ownerEmail } from "./roleResolver.js";
import type {
  AdminApprovalRequest,
  AuditLog,
  Booking,
  Gift,
  ServiceJob,
  Payment,
  Invoice,
  Membership,
  Vehicle,
  ApprovalRequest,
  QuoteJourney,
  StoreOrder,
  NotificationType,
  NotificationEntityType,
} from "@autodeck/core";
import { rulesOf, waitEndsAt, timeText, isPayLaterRequest, isStaffProblem, staffProblemText, PAY_LATER_PREFIX, needsNewTime, orderHasNoTime, storeOrderNeedsFitting, FIRST_STUDIO_ID } from "@autodeck/core";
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

const PAPER_LABEL: Record<string, string> = { RC: "RC book", INSURANCE: "insurance paper", PUC: "PUC paper", FASTAG: "FASTag paper", OTHER: "document" };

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
      if (booking.checkOf && booking.waitingSince) return { userId: booking.customerId, type: "booking_confirmed", title: "Your free check", body: `We will look at your ${vehicle} and put it right. Pick your time, there is nothing to pay.`, entityType: "Booking", entityId: booking.id, dedupeKey: `booking-confirmed-${booking.id}` };
      const paidOnline = log.action === "booking.confirmed", order = orderHasNoTime(booking) ? orderBookingWords("confirmed", vehicle) : null;
      if (order) return { userId: booking.customerId, type: order[0], title: order[1], body: order[2], entityType: "Booking", entityId: booking.id, dedupeKey: `booking-confirmed-${booking.id}` };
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
        title: (booking.order && orderBookingWords("expired", vehicle)?.[1]) || "Slot released",
        body: (booking.order && orderBookingWords("expired", vehicle)?.[2]) || `Payment for your ${vehicle} booking was not completed in 15 minutes, so we released the slot. Book again whenever you like.`,
        entityType: "Booking",
        entityId: booking.id,
        dedupeKey: `booking-expired-${booking.id}`,
      };
    }

    case "visit.serviceCancelled": {
      const visit = (await db.collection(COLLECTIONS.carVisits()).doc(log.entityId).get()).data() as { vehicleId?: string } | undefined;
      return joinedCancelNotification(db, log, visit?.vehicleId ? await vehicleLabel(db, visit.vehicleId) : null);
    }

    case "payment.refunded":
    case "payment.offline_returned":
      return moneyBackNotification(db, log);

    case "booking.cancelled": {
      const booking = (await db.collection(COLLECTIONS.bookings()).doc(log.entityId).get()).data() as
        | Booking
        | undefined;
      if (!booking) return null;
      const vehicle = await vehicleLabel(db, booking.vehicleId);
      if (log.metadata?.["visitId"]) return joinedCancelNotification(db, log, vehicle);
      const auto = !!log.metadata?.["autoCancelled"], money = cancelMoneyText(log.after);
      const ended = auto && booking.order && !booking.missCount ? orderBookingWords("ended", vehicle) : null;
      if (ended) return { userId: booking.customerId, type: ended[0], title: ended[1], body: ended[2], entityType: "Booking", entityId: booking.id };
      return {
        userId: booking.customerId,
        type: "booking_cancelled",
        title: auto ? "We missed you today" : "Booking cancelled",
        body: auto ? `Your ${vehicle} did not make it in, so we released the slot. Pick a new time whenever you like.` : `Your ${vehicle} booking is cancelled. ${money || "Rebook whenever it suits you."}`,
        dedupeKey: `booking-cancelled-${booking.id}`,
        entityType: "Booking",
        entityId: booking.id,
      };
    }

    case "order.updated": {
      const booking = (await db.collection(COLLECTIONS.bookings()).doc(log.entityId).get()).data() as Booking | undefined;
      const words = booking ? orderStepWords(log, booking, await vehicleLabel(db, booking.vehicleId)) : null;
      return booking && words ? { userId: booking.customerId, type: words[0], title: words[1], body: words[2], entityType: "Booking", entityId: booking.id, dedupeKey: `${log.id}-customer` } : null;
    }

    case "booking.service_removed": {
      const booking = (await db.collection(COLLECTIONS.bookings()).doc(log.entityId).get()).data() as Booking | undefined;
      return booking ? serviceRemovedNotification(log, booking, await vehicleLabel(db, booking.vehicleId)) : null;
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

    case "serviceQuote.offer":
    case "serviceQuote.office_answer":
    case "serviceQuote.close":
    case "serviceQuote.extend":
    case "serviceQuote.reopen": {
      // The customer hears about a price, an answer the office recorded for them, and a quote the office opened again.
      if (log.action === "serviceQuote.reopen" && log.performedByRole === "customer") return null;
      const q = (await db.collection(COLLECTIONS.serviceQuoteJourneys()).doc(log.entityId).get()).data() as QuoteJourney | undefined;
      if (!q) return null;
      const vehicle = await vehicleLabel(db, q.scope.vehicleId);
      const yes = log.metadata?.["decision"] === "accept";
      const [type, title, body]: [NotificationType, string, string] =
        log.action === "serviceQuote.offer" ? ["quote_ready", "Your price is ready", `Open the price for your ${vehicle} to see the work and say yes or no. Work starts only after you say yes.`]
        : log.action === "serviceQuote.reopen" ? ["quote_ready", "Your quote is open again", `As discussed, the price for your ${vehicle} is open again. Say yes to pick a time.`]
        : log.action === "serviceQuote.extend" ? ["quote_ready", "Same price, open again", `The price for your ${vehicle} is open again. Say yes to pick a time.`]
        : log.action === "serviceQuote.close" ? ["quote_declined", "We cannot take this one", `We are not able to do this work on your ${vehicle}. Message us if you want to talk about it.`]
        : yes ? ["quote_approved", "Price agreed", `As agreed with our office, ${q.offer?.mustOrder ? "pay half and we order it for" : "pick a time for the work on"} your ${vehicle}.`]
        : ["quote_declined", "Quote closed", `As agreed with our office, we closed the price for your ${vehicle}. You can open it again any time from Quotes.`];
      return { userId: q.customerId, type, title, body, entityType: "Quote", entityId: q.id, dedupeKey: `${log.id}-customer` };
    }

    case "review.replied": {
      const text = String(log.metadata?.["text"] ?? "").trim();
      const customerId = log.after?.["customerId"];
      const bookingId = log.after?.["bookingId"];
      const jobId = log.after?.["jobId"];
      if (!text || typeof customerId !== "string") return null;
      return { userId: customerId, type: "office_message", title: "AutoDeck replied to your review", body: text, entityType: typeof bookingId === "string" ? "Booking" : "Job", entityId: typeof bookingId === "string" ? bookingId : typeof jobId === "string" ? jobId : null, dedupeKey: `${log.id}-customer` };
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
      if (!booking || !needsNewTime(booking) || (log.metadata?.["scheduledAt"] && log.metadata["scheduledAt"] !== booking.scheduledAt)) return null;
      const vehicle = await vehicleLabel(db, booking.vehicleId), until = new Date(waitEndsAt(Date.parse(booking.waitingSince ?? booking.scheduledAt), rulesOf(booking))).toISOString();
      return {
        userId: booking.customerId,
        type: "booking_missed",
        title: "Your booking is kept",
        body: `Your ${vehicle} did not come in on ${formatDateIST(booking.scheduledAt)}. Pick a new time by ${formatDateIST(until)}, it is free.`,
        entityType: "Booking",
        entityId: booking.id,
      };
    }

    case "booking.dropped_off": {
      const booking = (await db.collection(COLLECTIONS.bookings()).doc(log.entityId).get()).data() as Booking | undefined;
      if (!booking?.droppedOffAt || booking.status !== "CONFIRMED") return null;
      return {
        userId: booking.customerId, type: "booking_confirmed", title: "Your car is with us",
        body: `Your ${await vehicleLabel(db, booking.vehicleId)} is parked at the studio. We start on ${formatDateIST(booking.scheduledAt)}.`,
        entityType: "Booking", entityId: booking.id,
      };
    }

    case "booking.new_time_asked": {
      const booking = (await db.collection(COLLECTIONS.bookings()).doc(log.entityId).get()).data() as Booking | undefined;
      if (!booking?.waitingSince || !booking.movedByUs) return null;
      return {
        userId: booking.customerId, type: "booking_missed", title: "We need to change your day",
        body: `Sorry, we cannot take your ${await vehicleLabel(db, booking.vehicleId)} on ${formatDateIST(booking.scheduledAt)}. Pick a new time, or cancel and get everything back.`,
        entityType: "Booking", entityId: booking.id,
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
      // They came late, so the car is ready later than we first said.
      const readyAt = log.after?.["readyAt"];
      if (nextStatus === "VEHICLE_RECEIVED" && typeof readyAt === "string") {
        const late = (await db.collection(COLLECTIONS.jobs()).doc(log.entityId).get()).data() as ServiceJob | undefined;
        if (!late || late.status === "CANCELLED") return null;
        const until = late.stay?.until;
        return {
          userId: late.customerId, type: "job_delayed", title: "Your car is with us",
          body: `We started later than booked, so your ${await vehicleLabel(db, late.vehicleId)} ${until ? `goes home ${formatDateIST(`${until}T06:30:00Z`)}` : `will be ready ${formatDateIST(readyAt)} at ${formatTimeIST(readyAt)}`}.`,
          entityType: late.bookingId ? "Booking" : null, entityId: late.bookingId,
        };
      }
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
      // A store sale sends its bill, which says the same thing. A walk-in buyer has no account to tell.
      if (!payment || payment.targetType === "store" || !payment.customerId) return null;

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
      // Buying a Club plan already says "You are in". Its bill waits on the Club page.
      if (!invoice?.customerId || isClubSale(invoice)) return null;
      return {
        userId: invoice.customerId,
        type: "invoice_issued",
        title: "Your bill is ready",
        body: `${invoice.invoiceNumber}, ${formatPaise(invoice.leftToPayPaise ?? invoice.total)}${invoice.leftToPayPaise ? " to pay" : ""}. Tap to view.`,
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

    // The Office gave a wash back, or more days on a gift. A wash that came back with a cancel is told in that message.
    case "membership.wash_restored": {
      if (log.after?.["byOffice"] !== true) return null;
      const m = (await db.collection(COLLECTIONS.memberships()).doc(log.entityId).get()).data() as Membership | undefined;
      if (!m) return null;
      const left = Math.max(0, m.washesTotal - m.washesUsed);
      return { userId: m.customerId, type: "membership_activated", title: "One Club wash is back", body: `You have ${left} ${left === 1 ? "wash" : "washes"} left on your plan.`, entityType: "Membership", entityId: log.entityId };
    }

    case "gift.days_added": {
      const gift = (await db.collection(COLLECTIONS.gifts()).doc(log.entityId).get()).data() as Gift | undefined;
      if (!gift?.expiresAt) return null;
      return { userId: gift.claimedBy ?? gift.buyerId, type: "gift_earned", title: "More time for your gift", body: `Your ${gift.serviceName ?? "gift wash"} can now be booked until ${formatDateIST(gift.expiresAt)}.`, entityType: "Gift", entityId: gift.id };
    }

    case "gift.earned": {
      const gift = (await db.collection(COLLECTIONS.gifts()).doc(log.entityId).get()).data() as Gift | undefined;
      if (!gift?.earned) return null;
      const until = gift.expiresAt ? formatDateIST(gift.expiresAt) : "";
      return {
        userId: gift.buyerId,
        type: "gift_earned",
        ...(gift.earned.why === "care"
          ? { title: "Your care wash is ready to book", body: `One ${gift.serviceName ?? "wash"} for the car we protected, from ${formatDateIST(`${gift.earned.fromDay}T06:30:00Z`)} to ${until}.` }
          : { title: "Your friend joined the Club", body: `A ${gift.serviceName ?? "wash"} is yours. Book it Monday to Friday, until ${until}.` }),
        entityType: "Gift",
        entityId: gift.id,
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
      const back = Number(log.metadata?.["refundPaise"] ?? 0);
      const body = back > 0 ? `The total for your ${vehicle} is now ${formatPaise(after)}. ${formatPaise(back)} goes back the way you paid.` : paid > 0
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

    case "job.service_changed": {
      const job = (await db.collection(COLLECTIONS.jobs()).doc(log.entityId).get()).data() as
        | ServiceJob
        | undefined;
      if (!job) return null;
      const from = String(log.before?.["serviceName"] ?? "").trim() || "your service";
      const to = String(log.after?.["serviceName"] ?? "").trim() || "a new service";
      const after = Number(log.after?.["totalAmount"] ?? job.totalAmount);
      const vehicle = await vehicleLabel(db, job.vehicleId);
      return {
        userId: job.customerId,
        type: "service_changed",
        title: "Service updated",
        body: `Your ${vehicle} is now booked for ${to} instead of ${from}. The new total is ${formatPaise(after)}.`,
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
      return {
        userId: approval.customerId,
        type: "approval_requested",
        title: "Quick approval needed",
        body: approval.carSize ? `${approval.reason} The price for this size is ${formatPaise(approval.newTotal)}, ${formatPaise(approval.priceImpact)} more. Work starts after your yes.`
          : `The studio suggests ${approval.serviceName} for your ${vehicle}, ${formatPaise(approval.priceImpact)} extra. It only goes ahead if you say yes.`,
        entityType: "Approval",
        entityId: approval.id,
      };
    }

    case "approval.approved": {
      const approval = (await db.collection(COLLECTIONS.approvals()).doc(log.entityId).get()).data() as
        | ApprovalRequest
        | undefined;
      if (!approval) return null;
      return {
        userId: approval.customerId,
        type: "approval_approved",
        title: "Approved",
        body: `${approval.carSize ? "Thank you. The price now fits your car." : `${approval.serviceName} is added.`} New total ${formatPaise(approval.newTotal)}.`,
        entityType: "Approval",
        entityId: approval.id,
      };
    }

    case "approval.rejected": {
      const approval = (await db.collection(COLLECTIONS.approvals()).doc(log.entityId).get()).data() as
        | ApprovalRequest
        | undefined;
      if (!approval) return null;
      return {
        userId: approval.customerId,
        type: "approval_rejected",
        title: "Noted",
        body: approval.carSize ? "We will talk to you before any work starts." : `We will skip ${approval.serviceName} and carry on with the rest.`,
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

    case "booking.reschedule_decided": {
      const req = log.after?.["rescheduleRequest"] as { status?: string; decisionNote?: string | null } | undefined;
      const booking = (await db.collection(COLLECTIONS.bookings()).doc(log.entityId).get()).data() as Booking | undefined;
      if (!booking || !req) return null;
      const vehicle = await vehicleLabel(db, booking.vehicleId);
      if (req.status === "approved") {
        return { userId: booking.customerId, type: "booking_rescheduled", title: "New time confirmed", body: `${cap(vehicle)} is now booked for ${formatDateIST(booking.scheduledAt)} at ${formatTimeIST(booking.scheduledAt)}.`, entityType: "Booking", entityId: booking.id };
      }
      if (req.status !== "declined") return null;
      const note = typeof req.decisionNote === "string" && req.decisionNote.trim() ? ` ${req.decisionNote.trim()}` : "";
      return { userId: booking.customerId, type: "reschedule_declined", title: "Time not changed", body: `We could not move ${vehicle}. It stays on ${formatDateIST(booking.scheduledAt)} at ${formatTimeIST(booking.scheduledAt)}.${note}`, entityType: "Booking", entityId: booking.id };
    }

    case "booking.quoted": {
      const booking = (await db.collection(COLLECTIONS.bookings()).doc(log.entityId).get()).data() as Booking | undefined;
      if (!booking) return null;
      const vehicle = await vehicleLabel(db, booking.vehicleId);
      return { userId: booking.customerId, type: "quote_ready", title: "Your price is ready", body: `We priced the work on ${vehicle}. Open the booking to see it.`, entityType: "Booking", entityId: booking.id };
    }

    case "paper.reviewed": {
      const status = log.after?.["status"];
      if (status !== "VERIFIED" && status !== "REJECTED") return null;
      const paper = (await db.collection(COLLECTIONS.papers()).doc(log.entityId).get()).data() as { customerId?: string; vehicleId?: string; kind?: string } | undefined;
      if (!paper?.customerId || !paper.vehicleId) return null;
      const what = PAPER_LABEL[paper.kind ?? ""] ?? "document";
      const vehicle = await vehicleLabel(db, paper.vehicleId);
      const reason = typeof log.after?.["rejectionReason"] === "string" && (log.after["rejectionReason"] as string).trim() ? ` ${(log.after["rejectionReason"] as string).trim()}` : "";
      return status === "VERIFIED"
        ? { userId: paper.customerId, type: "paper_verified", title: `${cap(what)} checked`, body: `We checked the ${what} for ${vehicle}. It is now marked as checked.`, entityType: "Vehicle", entityId: paper.vehicleId }
        : { userId: paper.customerId, type: "paper_rejected", title: `${cap(what)} not accepted`, body: `We could not accept the ${what} for ${vehicle}.${reason} You can add it again from the car page.`, entityType: "Vehicle", entityId: paper.vehicleId };
    }

    case "protection.verified": {
      const vehicleId = log.metadata?.["vehicleId"];
      if (typeof vehicleId !== "string") return null;
      const vehicle = (await db.collection(COLLECTIONS.vehicles()).doc(vehicleId).get()).data() as Vehicle | undefined;
      if (!vehicle?.ownerId) return null;
      return { userId: vehicle.ownerId, type: "protection_verified", title: "Protection checked", body: `We checked the protection record on ${await vehicleLabel(db, vehicleId)}.`, entityType: "Vehicle", entityId: vehicleId };
    }

    case "store.order_updated": {
      const before = log.before?.["status"], next = log.after?.["status"];
      const customerId = log.metadata?.["customerId"], number = log.metadata?.["number"];
      if (typeof customerId !== "string" || next === before || typeof next !== "string") return null;
      const order = (await db.collection(COLLECTIONS.storeOrders()).doc(log.entityId).get()).data() as StoreOrder | undefined;
      const fitted = !!order && storeOrderNeedsFitting(order);
      const ref = typeof number === "string" || typeof number === "number" ? ` ${number}` : "";
      const reason = typeof log.metadata?.["reason"] === "string" ? ` ${log.metadata["reason"] as string}` : "";
      const text: Record<string, [string, string]> = {
        packed: ["Order packed", `Order${ref} is packed.`],
        ready: fitted
          ? ["Ready to fit", `Your part for order${ref} is ready.${order.paid ? "" : " Pay at the studio before we fit it."}`]
          : ["Ready to collect", `Order${ref} is ready. ${order?.paid ? "Collect it at the studio." : "Collect it at the studio within 7 days and pay there."}`],
        out_for_delivery: ["On the way", `Order${ref} is out for delivery.`],
        completed: ["Order done", `Order${ref} is complete. Thank you.${fitted ? "" : " Unused items can be exchanged for 7 days."}`],
        cancelled: ["Order cancelled", `The studio cancelled order${ref}.${reason}`],
      };
      const t = text[next];
      if (!t || (next === "packed" && order?.fulfilment !== "deliver")) return null;
      return { userId: customerId, type: "store_order_update", title: t[0], body: t[1], entityType: "StoreOrder", entityId: log.entityId };
    }

    case "store.refunded": {
      const customerId = log.metadata?.["customerId"], amount = log.after?.["amountPaise"];
      if (typeof customerId !== "string" || typeof amount !== "number") return null;
      return { userId: customerId, type: "store_order_update", title: "Money returned", body: `${formatPaise(amount)} is refunded for order ${String(log.metadata?.["number"] ?? "")}.`, entityType: "StoreOrder", entityId: log.entityId };
    }

    case "carListing.reviewed": {
      const decision = log.after?.["decision"];
      const listing = (await db.collection(COLLECTIONS.carListings()).doc(log.entityId).get()).data() as { sellerId?: string | null; rejectionReason?: string | null; title?: string } | undefined;
      if (!listing?.sellerId || (decision !== "approve" && decision !== "reject")) return null;
      return decision === "approve"
        ? { userId: listing.sellerId, type: "listing_approved", title: "Your car is live", body: "Your car is now listed for sale. Buyers talk to the studio, and we call you.", entityType: "Listing", entityId: log.entityId }
        : { userId: listing.sellerId, type: "listing_rejected", title: "Listing not approved", body: `We could not list your car.${listing.rejectionReason ? ` ${listing.rejectionReason}` : ""} You can edit it and send it again.`, entityType: "Listing", entityId: log.entityId };
    }

    default:
      return null;
  }
}

const dayWord = (d: unknown): string => (/^\d{4}-\d{2}-\d{2}$/.test(String(d)) ? new Date(`${String(d)}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "long", timeZone: "UTC" }) : "");
const monthWord = (m: unknown): string => (/^\d{4}-\d{2}$/.test(String(m)) ? new Date(`${String(m)}-01T00:00:00Z`).toLocaleDateString("en-IN", { month: "long", timeZone: "UTC" }) : "This month");
const leaveDates = (log: AuditLog): string => [...new Set([dayWord(log.after?.["from"]), dayWord(log.after?.["to"])])].filter(Boolean).join(" to ");

/** Staff-facing alerts: one draft per active admin on the tenant. Price edits
 * alert the office on every change (owner decision, 5 Dec 2026); so do service changes. Returns []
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
    const mode = log.metadata?.["mode"] === "raise_after_partial_payment" ? "raise after part payment" : log.metadata?.["mode"] === "price_off" ? "lower price" : "price edit";
    title = `Price changed: ${formatPaise(before)} to ${formatPaise(after)}`;
    body = `${who} made a ${mode} on job ${log.entityId.slice(0, 8)}.${reason ? ` Reason: ${reason}.` : ""}`;
    entityType = "Job";
    entityId = log.entityId;
  } else if (log.action === "job.service_changed") {
    const who = log.performedByName ?? log.performedBy;
    const reason = String(log.metadata?.["reason"] ?? "").trim();
    const from = String(log.before?.["serviceName"] ?? "").trim() || "previous service";
    const to = String(log.after?.["serviceName"] ?? "").trim() || "new service";
    const before = Number(log.before?.["totalAmount"] ?? 0);
    const after = Number(log.after?.["totalAmount"] ?? 0);
    title = `Service changed on job ${log.entityId.slice(0, 8)}`;
    body = `${who} changed ${from} (${formatPaise(before)}) to ${to} (${formatPaise(after)}).${reason ? ` Reason: ${reason}.` : ""}`;
    entityType = "Job";
    entityId = log.entityId;
  } else if (log.action === "adminApproval.requested") {
    // Staff are waiting at the counter for this answer, so the office hears at once.
    const ask = (await db.collection(COLLECTIONS.adminApprovalRequests()).doc(log.entityId).get()).data() as AdminApprovalRequest | undefined;
    if (!ask || ask.tenantId !== log.tenantId || ask.status !== "pending") return [];
    title = isPayLaterRequest(ask) ? "Can this customer pay later?" : isStaffProblem(ask) ? "Staff reported a problem" : "Staff need an answer";
    body = isPayLaterRequest(ask) ? ask.reason.slice(PAY_LATER_PREFIX.length) : isStaffProblem(ask) ? staffProblemText(ask.reason) : ask.reason;
    if (ask.targetType === "job") { entityType = "Job"; entityId = ask.targetId; }
  } else if (log.action === "customer.message_to_office") {
    const text = String(log.metadata?.["text"] ?? "").trim();
    const name = String(log.after?.["name"] ?? "").trim() || "A customer";
    if (!text) return [];
    const uids = await staffUids(db, log, "office");
    return uids.map((uid) => ({
      userId: uid,
      type: "job_message_staff" as NotificationDraft["type"],
      title: `Message from ${name}`,
      body: text,
      entityType: "Message" as NotificationEntityType,
      entityId: log.entityId,
      dedupeKey: `${log.id}-staff-${uid}`,
    }));
  } else if (log.action.startsWith("serviceQuote.")) {
    if (!quoteStaffAlert(log, "")) return [];
    const q = (await db.collection(COLLECTIONS.serviceQuoteJourneys()).doc(log.entityId).get()).data() as QuoteJourney | undefined;
    const alert = quoteStaffAlert(log, q?.scope.vehicleId ? await vehicleLabel(db, q.scope.vehicleId) : "car");
    if (!alert) return [];
    const uids = await staffUids(db, log, alert.to);
    // Nobody is alerted about their own step.
    return uids.filter((uid) => uid !== log.performedBy).map((uid) => ({
      userId: uid,
      type: "quote_alert_staff" as NotificationDraft["type"],
      title: alert.title,
      body: alert.body,
      entityType: "Quote" as NotificationEntityType,
      entityId: log.entityId,
      dedupeKey: `${log.id}-staff-${uid}`,
    }));
  } else if (log.action === "attendance.overtime_asked" || log.action === "staff.leave_asked") {
    const who = String(log.after?.["name"] ?? "Someone"), note = String(log.after?.["note"] ?? "").trim();
    title = log.action === "staff.leave_asked" ? `${who} asked for time off` : `${who} added ${timeText(Number(log.after?.["minutes"] ?? 0))} extra`;
    body = [log.action === "staff.leave_asked" ? leaveDates(log) : dayWord(log.after?.["date"]), note].filter(Boolean).join(". ") || "Answer in Team.";
  } else if (log.action === "attendance.overtime_decided" || log.action === "staff.leave_decided" || log.action === "salary.paid") {
    // Only the person it is about hears it. No amount goes into an alert, which can show on a locked phone.
    const to = String(log.metadata?.["toUid"] ?? ""), said = String(log.after?.["status"] ?? "");
    if (!to) return [];
    const [t, b] = log.action === "salary.paid" ? ["Your salary is paid", `${monthWord(log.after?.["month"])}. See it in Me.`]
      : log.action === "staff.leave_decided" ? [said === "declined" ? "Time off: the office said no" : said === "paid" ? "Time off: yes, paid" : "Time off: yes, not paid", leaveDates(log)]
      : [said === "approved" ? "Extra time: yes" : "Extra time: the office said no", `${timeText(Number(log.after?.["minutes"] ?? 0))} on ${dayWord(log.after?.["date"])}`];
    return [{ userId: to, type: "floor_alert_staff", title: t!, body: b!, entityType: null, entityId: null, dedupeKey: `${log.id}-staff-${to}` }];
  } else if (log.action === "job.assigned") {
    // Only the person who was given the car hears it, and never about a car they took themselves.
    const to = String(log.metadata?.["toUid"] ?? "");
    if (!to || to === log.performedBy) return [];
    return [{ userId: to, type: "floor_alert_staff", title: "This car is yours now", body: String(log.after?.["registrationNumber"] ?? "") || "Open the car to see the work.", entityType: "Job", entityId: log.entityId, dedupeKey: `${log.id}-staff-${to}` }];
  } else if (customerAsk(log)) {
    const ask = customerAsk(log)!;
    title = ask.title; body = ask.body; entityType = ask.entityType; entityId = ask.entityId;
    if (log.action === "store.order_cancelled" || log.action === "booking.service_removed" || log.action.startsWith("booking.quote_")) {
      const floor = await floorStaffAlerts(db, log);
      const office = (await staffUids(db, log, "office")).filter((uid) => !floor.some((f) => f.userId === uid));
      return [...floor, ...office.map((uid) => ({ userId: uid, type: "quote_alert_staff" as NotificationDraft["type"], title, body, entityType, entityId, dedupeKey: `${log.id}-staff-${uid}` }))];
    }
  } else {
    return floorStaffAlerts(db, log);
  }

  const uids = (await staffUids(db, log, "office")).filter((uid) => log.action !== "adminApproval.requested" || uid !== log.performedBy);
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

/** What the office hears when a customer asks for something in the app, so nothing waits for someone to open Today. */
export function customerAsk(log: AuditLog): { title: string; body: string; entityType: NotificationEntityType | null; entityId: string | null } | null {
  if (log.performedByRole !== "customer") return null;
  const say = (title: string, body: string, entityType: NotificationEntityType | null = null) => ({ title, body, entityType, entityId: entityType ? log.entityId : null });
  switch (log.action) {
    case "pickup.requested": {
      const kind = log.after?.["kind"];
      return say(kind === "drop" ? "Drop asked" : kind === "both" ? "Pickup and drop asked" : "Pickup asked", "Plan it in Pickups.");
    }
    case "booking.reschedule_requested": return say("New time asked", "A customer wants to move a booking. Say yes or no in Bookings.", "Booking");
    case "booking.quote_approved": return say("Customer said yes", "The price is agreed. The work can start.", "Booking");
    case "booking.quote_declined": return say("Customer said no", "The price is declined. Call them, or give the car back.", "Booking");
    case "booking.service_removed": {
      const back = Number(log.after?.["refundPaise"] ?? 0), what = String(log.after?.["serviceName"] ?? "A service");
      return back > 0 ? say("Refund to approve", `The customer took ${what} off a paid booking. ${formatPaise(back)} goes back when you say yes.`, "Booking") : say("Service taken off", `The customer took ${what} off a booking. The rest goes ahead.`, "Booking");
    }
    case "visit.requested": return say("Visit planned", "A customer planned a visit for several services.");
    case "visit.coordination_requested": return say("Visit question", "A customer wants several services in one visit and needs an answer.");
    case "carListing.submitted": return say("Car to approve", "A customer wants to sell a car. Check it before it goes on sale.");
    case "carLead.created": return say("Buyer interested", "Someone asked about a car for sale. Call them.");
    case "paper.submitted": return say("Papers to check", "A customer sent a document.");
    case "store.order_cancelled": return say("Store order cancelled", `The customer cancelled order ${String(log.metadata?.["number"] ?? "")}.`, "StoreOrder");
    case "account.deletion_requested": return say("A customer is leaving", "They asked to delete their account. They can change their mind for 7 days.");
    default: return null;
  }
}

type QuoteAlertTo = "office" | "floor" | "both";

/** Who hears about each garage quote step (docs/GARAGE-QUOTES-PLAN.md). "office" is active admins, "floor" is staff at the quote's studio. */
export function quoteStaffAlert(log: AuditLog, car: string): { to: QuoteAlertTo; title: string; body: string } | null {
  const decision = log.metadata?.["decision"];
  const note = typeof log.metadata?.["note"] === "string" ? ` Note: ${String(log.metadata["note"])}` : "";
  switch (log.action) {
    case "serviceQuote.requested": return { to: "office", title: "New quote request", body: `A customer asked for a price for the ${car}.` };
    case "serviceQuote.confirm_inspection": return { to: "both", title: "Car coming for inspection", body: `The customer brings the ${car} in for a free check.` };
    case "serviceQuote.draft": return { to: "office", title: "Garage quote to check", body: `The team wrote a price for the ${car}. Check it and send it to the customer.` };
    case "serviceQuote.return_draft": return { to: "floor", title: "Quote sent back", body: `The office sent the price for the ${car} back.${note}` };
    case "serviceQuote.answer":
      if (decision === "accept") return { to: "both", title: "Customer said yes", body: `They want the work on the ${car}. The next step is with them.` };
      if (decision === "decline") return { to: "both", title: "Customer said no", body: `They do not want the work on the ${car} at this price.` };
      return { to: "both", title: "Customer wants an inspection", body: `They want to show us the ${car} first.` };
    case "serviceQuote.reopen":
      return log.performedByRole === "customer" ? { to: "both", title: "Customer asked again", body: `They want the price for the ${car} again.` } : null;
    case "serviceQuote.office_answer":
      return { to: "floor", title: decision === "accept" ? "Office recorded a yes" : "Office recorded a no", body: `The office saved the customer's answer for the ${car}.${note}` };
    case "serviceQuote.close": return log.performedByRole === "studio"
      ? { to: "both", title: "Team said no", body: `We cannot do the work on the ${car}. The customer is told.` }
      : { to: "floor", title: "Request closed", body: `The office closed the price for the ${car}. No work on it.` };
    case "serviceQuote.record_booking": return { to: "both", title: "Quote booked", body: `The customer picked a time for the ${car}.` };
    default: return null;
  }
}

/** What the floor hears about a day-to-day event, from facts already read. Pure, so it is easy to test. */
export type FloorFacts =
  | { kind: "booking"; status: string; when: string; vehicle: string; service?: string }
  | { kind: "approval"; serviceName: string; vehicle: string; size?: boolean }
  | { kind: "pickup"; status: string; legs: "pickup" | "drop" | "both"; when: string | null }
  | { kind: "store"; number: string; fulfilment: string }
  | { kind: "payLater"; duePaise: number; vehicle: string };

export function floorAlertText(action: string, f: FloorFacts): { title: string; body: string } | null {
  if (f.kind === "booking") {
    if (action === "booking.created" || action === "booking.confirmed") {
      if (action === "booking.created" && f.status === "PENDING") return null; // held until paid; alerted on confirm
      return { title: "New booking", body: `${cap(f.vehicle)}, ${f.when}.` };
    }
    if (action === "booking.quote_approved" || action === "booking.quote_approved_by_office") return { title: "Price agreed", body: `Start the work on the ${f.vehicle}.` };
    if (action === "booking.quote_declined") return { title: "Customer said no", body: `No work on the ${f.vehicle}. Get it ready to give back.` };
    if (action === "booking.cancelled") return { title: "Booking cancelled", body: `${cap(f.vehicle)}, ${f.when} is cancelled. The slot is free.` };
    if (action === "booking.service_removed") return { title: "Service taken off", body: `${f.service ?? "One service"} is off the ${f.vehicle}, ${f.when}. The rest goes ahead.` };
    if (action === "booking.rescheduled" || action === "booking.reschedule_decided") return { title: "Booking moved", body: `${cap(f.vehicle)} now comes ${f.when}.` };
    return null;
  }
  if (f.kind === "payLater") return { title: "Pay later allowed", body: `Hand over ${f.vehicle}. ${formatPaise(f.duePaise)} will be collected later.` };
  if (f.kind === "store") {
    if (action === "store.order_placed") return { title: "New store order", body: `Order ${f.number}: pack it ${f.fulfilment === "deliver" ? "for delivery" : "for the customer to collect"}.` };
    if (action === "store.order_cancelled") return { title: "Store order cancelled", body: `Do not pack order ${f.number}. The customer cancelled it.` };
    return null;
  }
  if (f.kind === "approval") {
    if (action === "approval.approved") return { title: "Customer said yes", body: f.size ? `The price now fits the ${f.vehicle}. Start the work.` : `Go ahead with ${f.serviceName} on the ${f.vehicle}.` };
    if (action === "approval.rejected") return { title: "Customer said no", body: f.size ? `They do not want the new price for the ${f.vehicle}. Do not start. Ask the office.` : `Skip ${f.serviceName} on the ${f.vehicle}. Carry on with the rest.` };
    return null;
  }
  if ((action === "pickup.updated" && f.status === "CONFIRMED") || action === "pickup.requested_by_office") {
    const what = f.legs === "both" ? "Pickup and drop" : f.legs === "pickup" ? "Pickup" : "Drop";
    return { title: `${what} to do`, body: f.when ? `${what} at ${f.when}.` : `${what} is booked. Check the time in Pickups.` };
  }
  return null;
}

const FLOOR_ACTIONS = new Set(["booking.created", "booking.confirmed", "booking.cancelled", "booking.service_removed", "booking.rescheduled", "booking.reschedule_decided", "booking.quote_approved", "booking.quote_approved_by_office", "booking.quote_declined", "store.order_placed", "store.order_cancelled", "approval.approved", "approval.rejected", "pickup.updated", "pickup.requested_by_office", "job.pay_later_allowed"]);

/** Floor alerts (studio staff at the event's studio): new, moved or cancelled bookings, the customer's answer on
 *  extra work, pickups to do and new store orders to pack. Nobody is alerted about their own step. */
async function floorStaffAlerts(db: Firestore, log: AuditLog): Promise<NotificationDraft[]> {
  if (!FLOOR_ACTIONS.has(log.action)) return [];
  let facts: FloorFacts | null = null;
  let studioId: string | null = log.studioId ?? null;
  let entityType: NotificationEntityType = "Booking";
  let entityId = log.entityId;
  // A declined reschedule changes nothing on the floor; only an approved one moves the car.
  if (log.action === "booking.reschedule_decided" && (log.after?.["rescheduleRequest"] as { status?: unknown } | undefined)?.status !== "approved") return [];
  if (log.action.startsWith("store.")) {
    const o = (await db.collection(COLLECTIONS.storeOrders()).doc(log.entityId).get()).data() as { tenantId?: string; number?: string; fulfilment?: string; studioId?: string | null } | undefined;
    if (!o || o.tenantId !== log.tenantId) return [];
    // Store orders belong to the business, not a studio; the first studio packs them.
    studioId = o.studioId ?? log.studioId ?? FIRST_STUDIO_ID;
    entityType = "StoreOrder";
    facts = { kind: "store", number: o.number ?? "", fulfilment: o.fulfilment ?? "collect" };
  } else if (log.action === "job.pay_later_allowed") {
    const j = (await db.collection(COLLECTIONS.jobs()).doc(log.entityId).get()).data() as ServiceJob | undefined;
    // The amount in the log covers every service of a shared visit, not only this one.
    const duePaise = log.after?.["duePaise"];
    if (!j || j.tenantId !== log.tenantId || typeof duePaise !== "number") return [];
    studioId = j.studioId;
    entityType = "Job";
    facts = { kind: "payLater", duePaise, vehicle: await vehicleLabel(db, j.vehicleId) };
  } else if (log.action.startsWith("booking.")) {
    const b = (await db.collection(COLLECTIONS.bookings()).doc(log.entityId).get()).data() as Booking | undefined;
    if (!b || b.tenantId !== log.tenantId) return [];
    if (log.action === "booking.created" && b.waitingSince) return []; // no time yet: the floor hears when it is picked
    studioId = b.studioId;
    facts = { kind: "booking", status: b.status, when: `${formatDateIST(b.scheduledAt)} at ${formatTimeIST(b.scheduledAt)}`, vehicle: await vehicleLabel(db, b.vehicleId), ...(typeof log.after?.["serviceName"] === "string" ? { service: log.after["serviceName"] } : {}) };
  } else if (log.action.startsWith("approval.")) {
    const a = (await db.collection(COLLECTIONS.approvals()).doc(log.entityId).get()).data() as ApprovalRequest | undefined;
    if (!a || a.tenantId !== log.tenantId) return [];
    studioId = a.studioId;
    entityType = "Job"; entityId = a.jobId;
    facts = { kind: "approval", serviceName: a.serviceName, vehicle: await vehicleLabel(db, a.vehicleId), size: Boolean(a.carSize) };
  } else {
    const r = (await db.collection(COLLECTIONS.pickupRequests()).doc(log.entityId).get()).data() as (PickupRequestForNotification & { tenantId?: string }) | undefined;
    if (!r || (r.tenantId !== undefined && r.tenantId !== log.tenantId)) return [];
    studioId = r.studioId;
    entityId = r.bookingId;
    const tz = await studioTimezone(db, r.studioId);
    const at = r.kind === "drop" ? r.agreedDropAt : r.agreedPickupAt;
    facts = { kind: "pickup", status: (log.after?.["status"] as string | undefined) ?? r.status, legs: r.kind, when: at ? formatDateTimeTz(at, tz) : null };
  }
  // Staff cancelling an order at the counter already know.
  if (log.action === "store.order_cancelled" && log.performedByRole !== "customer") return [];
  const text = facts ? floorAlertText(log.action, facts) : null;
  if (!text || !studioId) return [];
  const uids = await staffUids(db, { ...log, studioId }, "floor");
  return uids.filter((uid) => uid !== log.performedBy).map((uid) => ({
    userId: uid,
    type: "floor_alert_staff" as NotificationDraft["type"],
    title: text.title,
    body: text.body,
    entityType,
    entityId,
    dedupeKey: `${log.id}-floor-${uid}`,
  }));
}

export async function staffUids(db: Firestore, log: Pick<AuditLog, "tenantId" | "studioId">, to: QuoteAlertTo): Promise<string[]> {
  const base = db.collection(COLLECTIONS.employees()).where("tenantId", "==", log.tenantId).where("active", "==", true);
  const queries = [];
  // The office is the owner's account (the only admin), plus any roster entry
  // still marked admin or superadmin from before the three-role change (QA-04).
  if (to !== "floor") for (const role of ["admin", "superadmin"]) queries.push(base.where("role", "==", role).limit(50).get());
  if (to !== "office" && log.studioId) queries.push(base.where("role", "==", "studio").where("studioId", "==", log.studioId).limit(50).get());
  const [snaps, owner] = await Promise.all([Promise.all(queries), to !== "floor" ? ownerUid() : Promise.resolve(null)]);
  const uids = snaps.flatMap((s) => s.docs.map((d) => String((d.data() as { authUid?: unknown }).authUid ?? "")));
  return [...new Set([...uids, owner ?? ""].filter((u) => u.length > 0))];
}

// The owner may have no roster entry, so their account is found by email. No
// account yet (or Auth unreachable) means no owner alert, never a failed event.
async function ownerUid(): Promise<string | null> {
  try {
    return (await getAuth().getUserByEmail(ownerEmail())).uid;
  } catch {
    return null;
  }
}
