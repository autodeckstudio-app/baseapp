// The office's daily "money to collect" alert (owner, 23 Dec 2026): every morning while any car that has gone home is
// not fully paid for, one alert says how much is waiting, from how many cars, and who has waited longest.
import type { Firestore } from "firebase-admin/firestore";
import { daysSince, toCollect, type Customer, type Notification, type ServiceJob } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { staffUids } from "./notification-events.js";

const rupees = (paise: number): string => `₹${Math.round(paise / 100).toLocaleString("en-IN")}`;

export function collectAlertText(a: { totalPaise: number; count: number; oldestName: string | null; oldestDays: number | null }): { title: string; body: string } {
  const since = a.oldestDays === null ? "" : a.oldestDays === 0 ? ", since today" : `, ${a.oldestDays} ${a.oldestDays === 1 ? "day" : "days"}`;
  return {
    title: `${rupees(a.totalPaise)} to collect`,
    body: `${a.count === 1 ? "1 car went" : `${a.count} cars went`} home without paying.${a.oldestName ? ` Longest waiting: ${a.oldestName}${since}.` : ""}`,
  };
}

/** Runs inside an existing daily job: a new schedule would be a billed resource. One alert per person per day. */
export async function sendMoneyToCollectAlert(db: Firestore, nowMs: number = Date.now()): Promise<{ sent: number }> {
  const snap = await db.collection(COLLECTIONS.jobs()).where("status", "==", "DELIVERED").where("paymentStatus", "in", ["unpaid", "partial"]).get();
  const byTenant = new Map<string, ServiceJob[]>();
  for (const d of snap.docs) { const j = d.data() as ServiceJob; byTenant.set(j.tenantId, [...(byTenant.get(j.tenantId) ?? []), j]); }
  const day = new Date(nowMs + 330 * 60_000).toISOString().slice(0, 10);
  let sent = 0;
  for (const [tenantId, jobs] of byTenant) {
    const open = toCollect(jobs);
    const oldest = open.entries[0];
    if (!oldest) continue;
    const customer = (await db.collection(COLLECTIONS.customers()).doc(oldest.job.customerId).get()).data() as Customer | undefined;
    const text = collectAlertText({ totalPaise: open.totalPaise, count: open.count, oldestName: customer?.name?.trim() || null, oldestDays: oldest.since ? daysSince(oldest.since, nowMs) : null });
    for (const uid of await staffUids(db, { tenantId, studioId: null }, "office")) {
      const id = `collect-${tenantId}-${day}-${uid}`;
      const n: Notification = { id, tenantId, userId: uid, auditLogId: id, type: "money_to_collect_staff", title: text.title, body: text.body, entityType: null, entityId: null, createdAt: new Date(nowMs).toISOString(), readAt: null };
      try { await db.collection(COLLECTIONS.notifications()).doc(id).create(n); sent++; } catch (e) { if ((e as { code?: number }).code !== 6) throw e; }
    }
  }
  return { sent };
}
