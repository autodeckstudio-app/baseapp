import { collection, query, where, orderBy, limit, onSnapshot, type Unsubscribe } from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import { COLLECTIONS } from "@autodeck/database";
import { createWebPush } from "@autodeck/ui/web";
import { db, functions } from "./firebase";

// The signed-in staff member's own alerts (new bookings, customer answers on extra work, pickups,
// garage quote steps). Same query shape as the customer inbox, so it uses the existing index.

export type StaffAlert = { id: string; title: string; body: string; entityType: string | null; entityId: string | null; createdAt: string };

export function listenToMyAlerts(tenantId: string, uid: string, next: (a: StaffAlert[]) => void, fail: (e: Error) => void): Unsubscribe {
  const q = query(collection(db, COLLECTIONS.notifications()), where("tenantId", "==", tenantId), where("userId", "==", uid), orderBy("createdAt", "desc"), limit(40));
  return onSnapshot(q, (s) => next(s.docs.map((d) => {
    const v = d.data() as Record<string, unknown>;
    return { id: d.id, title: String(v["title"] ?? ""), body: String(v["body"] ?? ""), entityType: typeof v["entityType"] === "string" ? v["entityType"] : null, entityId: typeof v["entityId"] === "string" ? v["entityId"] : null, createdAt: String(v["createdAt"] ?? "") };
  })), fail);
}

// "New" is per device: the time this person last opened Alerts here. Missing storage just means everything reads as seen.
const KEY = "autodeck.studio.alertsSeenAt";
export function alertsSeenAt(): string {
  try { return (globalThis as { localStorage?: Storage }).localStorage?.getItem(KEY) ?? ""; } catch { return ""; }
}
export function markAlertsSeen(at = new Date().toISOString()): void {
  try { (globalThis as { localStorage?: Storage }).localStorage?.setItem(KEY, at); } catch { /* private window */ }
}
export function countNew(alerts: StaffAlert[], seenAt: string): number {
  return seenAt ? alerts.filter((a) => a.createdAt > seenAt).length : 0;
}

/** Where a tap goes on the floor app. Only jobs have a page here; everything else opens Today. */
export function alertRoute(a: StaffAlert): string | null {
  if (a.entityType === "Job" && a.entityId) return `/(tabs)/jobs/${a.entityId}`;
  if (a.entityType === "Quote") return "/(tabs)/service-quotes";
  if (a.entityType === "StoreOrder") return "/(tabs)/store-orders";
  if (a.title.endsWith(" to do")) return "/(tabs)/pickups";
  if (a.entityType === "Booking") return "/(tabs)/expected";
  return null;
}

// Phone alerts for staff: the same web push as the customer and office apps (shared in @autodeck/ui/web).
// The VAPID value is the project's public Web Push certificate; EXPO_PUBLIC_FIREBASE_VAPID_KEY overrides it.
const STAFF_VAPID_KEY = process.env["EXPO_PUBLIC_FIREBASE_VAPID_KEY"] ?? "BM4fcynnn84IEkH5nCi_VSAqUBVvS_xqOUW8Vsf-VAxKNXxVWfTZ-NjebGh5LLZzWjnlO0T_x4Y_-QjdHY8M9vc";
export type { PushPermission } from "@autodeck/ui/web";
export const staffPush = createWebPush({
  vapidKey: STAFF_VAPID_KEY,
  loadMessaging: async () => {
    const { getMessaging, getToken, onMessage } = await import("firebase/messaging");
    const { getApp } = await import("firebase/app");
    const m = getMessaging(getApp());
    return {
      getToken: (reg, vapidKey) => getToken(m, { vapidKey, serviceWorkerRegistration: reg as never }),
      onMessage: (handler) => onMessage(m, (p) => handler(p.notification?.title ?? "AutoDeck Studio", p.notification?.body ?? "")),
    };
  },
  saveToken: async (token) => { await httpsCallable(functions, "registerPushToken")({ token }); },
});
