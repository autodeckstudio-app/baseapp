// What a customer hears when a booking or one service is cancelled and when money goes back to them (owner, 25 Dec 2026).
// Amounts come from the recorded event only, never worked out again here.
import type { Firestore } from "firebase-admin/firestore";
import type { AuditLog, Booking, Payment, ServiceJob, SharedVisit } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import type { NotificationDraft } from "./notification-events.js";

export const rupees = (paise: number) => `₹${(paise / 100).toLocaleString("en-IN", { minimumFractionDigits: paise % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
const paise = (v: unknown): number => (typeof v === "number" && Number.isSafeInteger(v) && v > 0 ? v : 0);

/** The money half of a cancel message, or "" when no money is involved. */
export function cancelMoneyText(after: AuditLog["after"]): string {
  const a = after ?? {};
  const back = paise(a["refundReviewPaise"]) || paise(a["returnReviewPaise"]) || paise(a["refundRequestedPaise"]) || paise(a["manualRefundDuePaise"]) || paise(a["refundPaise"]);
  const fee = a["feeStatus"] === "waived" ? 0 : paise(a["feePaise"]) || paise(a["cancellationFeePaise"]);
  if (a["workStopped"]) return [fee ? `You paid ${rupees(fee)} for the work done and the product used.` : "", back ? `${rupees(back)} will come back to you. We tell you when it is sent.` : ""].filter(Boolean).join(" ");
  if (back) return `${rupees(back)} will come back to you${fee ? `, after the ${rupees(fee)} cancellation charge` : ""}. We tell you when it is sent.`;
  return fee ? `A ${rupees(fee)} cancellation charge applies.` : "";
}

async function serviceLabel(db: Firestore, booking: Booking | undefined, serviceId: string | undefined): Promise<string> {
  const lines = booking?.lines ?? [];
  if (lines.length > 1) return `${lines[0]!.name} and ${lines.length - 1} more`;
  if (lines[0]) return lines[0].name;
  const name = serviceId ? (await db.collection(COLLECTIONS.services()).doc(serviceId).get()).data()?.["name"] : null;
  return typeof name === "string" && name ? name : "One service";
}

/** One service of a joined visit is cancelled: name it, and say whether the rest goes ahead. */
export async function joinedCancelNotification(db: Firestore, log: AuditLog, vehicle: string | null): Promise<NotificationDraft | null> {
  const visitId = log.action === "visit.serviceCancelled" ? log.entityId : log.metadata?.["visitId"];
  if (typeof visitId !== "string") return null;
  const visit = (await db.collection(COLLECTIONS.carVisits()).doc(visitId).get()).data() as SharedVisit | undefined;
  if (!visit || visit.tenantId !== log.tenantId) return null;
  const jobs = (await Promise.all(visit.jobIds.map((id) => db.collection(COLLECTIONS.jobs()).doc(id).get()))).map((d) => d.data() as ServiceJob | undefined);
  const job = jobs.find((j) => (log.action === "visit.serviceCancelled" ? j?.id === log.after?.["jobId"] : j?.bookingId === log.entityId));
  if (!job) return null;
  const booking = job.bookingId ? (await db.collection(COLLECTIONS.bookings()).doc(job.bookingId).get()).data() as Booking | undefined : undefined;
  const rest = jobs.some((j) => j && j.id !== job.id && !["CANCELLED", "DELIVERED"].includes(j.status));
  const what = await serviceLabel(db, booking, job.serviceId);
  const money = cancelMoneyText(log.after);
  return {
    userId: visit.customerId,
    type: "booking_cancelled",
    title: rest ? "One service cancelled" : "Booking cancelled",
    body: [`${what}${vehicle ? ` for your ${vehicle}` : ""} is cancelled.`, rest ? "The rest goes ahead." : "", money].filter(Boolean).join(" "),
    entityType: job.bookingId ? "Booking" : null,
    entityId: job.bookingId,
    dedupeKey: `service-cancelled-${job.id}`,
  };
}

/** One service came off and the rest goes on. Whoever took it off, the customer reads the same facts. */
export function serviceRemovedNotification(log: AuditLog, booking: Booking, vehicle: string): NotificationDraft {
  const money = cancelMoneyText(log.after);
  return {
    userId: booking.customerId,
    type: "service_changed",
    title: "Service taken off",
    body: [`${String(log.after?.["serviceName"] ?? "One service")} is off the booking for your ${vehicle}. The rest goes ahead.`, money].filter(Boolean).join(" "),
    entityType: "Booking",
    entityId: booking.id,
    dedupeKey: `service-removed-${booking.id}-${String(log.after?.["removalId"] ?? log.id)}`,
  };
}

/** The money has left us. Store orders have their own message. */
export async function moneyBackNotification(db: Firestore, log: AuditLog): Promise<NotificationDraft | null> {
  if (log.metadata?.["storeOrder"]) return null;
  const amount = paise(log.after?.["amountPaise"]) || paise(log.after?.["refundAmount"]);
  if (!amount) return null;
  let customerId = log.metadata?.["customerId"], bookingId = log.metadata?.["bookingId"];
  if (typeof customerId !== "string") {
    const source = log.entityType === "carVisit"
      ? (await db.collection(COLLECTIONS.jobs()).doc(String(log.after?.["jobId"] ?? "none")).get()).data() as ServiceJob | undefined
      : (await db.collection(COLLECTIONS.payments()).doc(log.entityId).get()).data() as Payment | undefined;
    if (!source || source.tenantId !== log.tenantId) return null;
    customerId = source.customerId; bookingId = source.bookingId;
  }
  if (typeof customerId !== "string" || !customerId) return null;
  const online = !!log.after?.["providerRefundId"];
  return {
    userId: customerId,
    type: "refund_sent",
    title: online ? "Refund sent" : "Money returned",
    body: online ? `${rupees(amount)} is on its way to the account or card you paid with. Banks can take 5 to 7 working days.` : `We returned ${rupees(amount)} to you.`,
    entityType: typeof bookingId === "string" && bookingId ? "Booking" : null,
    entityId: typeof bookingId === "string" && bookingId ? bookingId : null,
  };
}
