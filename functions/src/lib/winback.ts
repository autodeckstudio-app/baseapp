// The one "time for your next visit" reminder (owner, 26 Dec 2026). No offer, no discount. It took the place of the 90-day
// "We miss you". Writes a Notification document (the push trigger sends it); the id is per customer and month, so a retry
// cannot send twice.
import type { Firestore } from "firebase-admin/firestore";
import { selectWinbackTargets, type Booking, type Gift, type Membership, type Notification, type ServiceJob } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";

const OPEN = ["PENDING", "CONFIRMED", "ACTIVE"];
export const WINBACK_TITLE = "Time for your next visit?";
export const winbackBody = (lastIso: string): string =>
  `You were last here on ${new Date(lastIso).toLocaleDateString("en-IN", { day: "numeric", month: "long", timeZone: "Asia/Kolkata" })}. Pick a time that suits you.`;

export async function sendWinbackNudges(db: Firestore, nowMs: number = Date.now()): Promise<{ sent: number }> {
  const col = (name: string) => db.collection(name);
  const [jobs, open, plans, gifts, nudges] = await Promise.all([
    col(COLLECTIONS.jobs()).where("status", "==", "DELIVERED").limit(5000).get(),
    col(COLLECTIONS.bookings()).where("status", "in", OPEN).limit(5000).get(),
    // Members and people with a wash waiting already get their own reminder before it ends.
    col(COLLECTIONS.memberships()).where("status", "==", "active").limit(5000).get(),
    col(COLLECTIONS.gifts()).where("status", "==", "ACTIVE").limit(5000).get(),
    col(COLLECTIONS.notifications()).where("type", "==", "winback").limit(5000).get(),
  ]);
  const visits: Record<string, string[]> = {}, tenantOf: Record<string, string> = {}, lastNudge: Record<string, string> = {};
  for (const d of jobs.docs) {
    const j = d.data() as ServiceJob;
    if (!j.customerId) continue;
    tenantOf[j.customerId] = j.tenantId;
    (visits[j.customerId] ??= []).push(j.pastService?.serviceDate ?? j.sealedAt ?? j.createdAt);
  }
  const skip = new Set([
    ...open.docs.map((d) => (d.data() as Booking).customerId),
    ...plans.docs.map((d) => (d.data() as Membership).customerId),
    ...gifts.docs.flatMap((d) => (d.data() as Gift).claimedBy ?? []),
  ]);
  for (const d of nudges.docs) {
    const n = d.data() as Notification;
    if (!lastNudge[n.userId] || n.createdAt > lastNudge[n.userId]!) lastNudge[n.userId] = n.createdAt;
  }
  const month = new Date(nowMs).toISOString().slice(0, 7);
  let sent = 0;
  for (const userId of selectWinbackTargets({ visits, skip, lastNudge, now: nowMs })) {
    const id = `winback-${userId}-${month}`, last = [...visits[userId]!].sort().at(-1)!;
    const n: Notification = { id, tenantId: tenantOf[userId]!, userId, auditLogId: id, type: "winback", title: WINBACK_TITLE, body: winbackBody(last), entityType: null, entityId: null, createdAt: new Date(nowMs).toISOString(), readAt: null };
    try { await col(COLLECTIONS.notifications()).doc(id).create(n); sent++; } catch (e) { if ((e as { code?: number }).code !== 6) throw e; }
  }
  return { sent };
}
