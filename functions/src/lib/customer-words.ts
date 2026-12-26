// Customers without the app get no alerts (owner, 26 Dec 2026). Their alert is kept as ready words for the Office to send
// on WhatsApp. Only what they must know or answer: steps they can see at the studio, and bills, are left out.
import type { Firestore } from "firebase-admin/firestore";
import { onTheApp, type Customer, type Notification, type NotificationType } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";

const WORTH_TELLING: ReadonlySet<NotificationType> = new Set<NotificationType>([
  "order_update", "booking_confirmed", "booking_cancelled", "booking_rescheduled", "booking_missed", "booking_reminder", "reschedule_declined",
  "job_delayed", "job_completed", "quote_ready", "approval_requested", "service_changed", "price_changed", "refund_sent", "pickup_confirmed", "pickup_declined",
]);
/** Older than this, nobody needs to hear it any more. */
const DAYS = 7;

/** Adds the mark when this customer can only be reached outside the app. */
export async function withWords(db: Firestore, n: Notification): Promise<Notification> {
  if (!WORTH_TELLING.has(n.type)) return n;
  const c = (await db.collection(COLLECTIONS.customers()).doc(n.userId).get()).data() as Customer | undefined;
  return c && !c.deletedAt && c.phone && !onTheApp(c) ? { ...n, toTell: true } : n;
}

/** The newest words for each booking, bill or price: an older one is no longer true. */
export async function wordsToSend(db: Firestore, tenantId: string, nowMs = Date.now()): Promise<Notification[]> {
  const rows = (await db.collection(COLLECTIONS.notifications()).where("tenantId", "==", tenantId).where("toTell", "==", true).limit(500).get()).docs.map((d) => d.data() as Notification);
  const newest = new Map<string, Notification>(), from = new Date(nowMs - DAYS * 86_400_000).toISOString();
  for (const n of rows.filter((r) => r.createdAt >= from).sort((a, b) => a.createdAt.localeCompare(b.createdAt))) newest.set(`${n.userId}:${n.entityId ?? n.id}`, n);
  return [...newest.values()].reverse();
}
