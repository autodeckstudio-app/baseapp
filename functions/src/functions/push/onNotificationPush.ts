import { onDocumentCreated } from "firebase-functions/v2/firestore";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { logger } from "firebase-functions/v2";
import { getMessaging } from "firebase-admin/messaging";
import { COLLECTIONS } from "@autodeck/database";
import { wantsPushFor, type NotificationType } from "@autodeck/core";

const PUSH_MAX_AGE_MS = 60 * 60 * 1000;

// Sends a web push for each in-app notification. OFF unless the function is
// deployed with PUSH_ENABLED=true, so deploying it changes nothing until then.
export const onNotificationPush = onDocumentCreated(
  { document: "notifications/{id}", region: "asia-south1", retry: true },
  async (event) => {
    if (process.env["PUSH_ENABLED"] !== "true") return;
    const n = event.data?.data() as { userId?: string; tenantId?: string; type?: NotificationType; title?: string; body?: string; entityType?: string; entityId?: string } | undefined;
    if (!n?.userId || !n.title) return;
    // A failed send is tried again, but a phone alert that is an hour late helps nobody. It is still in the app's list.
    if (Date.now() - Date.parse(event.time) > PUSH_MAX_AGE_MS) return;
    const db = getFirestore();
    // The customer's Settings switches decide which phone alerts they get.
    // The in-app list still shows every notification.
    if (n.type) {
      const owners = await db.collection(COLLECTIONS.customers()).where("authUid", "==", n.userId).limit(3).get();
      const live = owners.docs.map((d) => d.data()).filter((c) => !c["deletedAt"] && (!n.tenantId || c["tenantId"] === n.tenantId));
      if (live.length === 1 && !wantsPushFor(live[0]?.["notificationPrefs"], n.type)) return;
    }
    const ref = db.collection(COLLECTIONS.pushTokens()).doc(n.userId);
    const tokens = ((await ref.get()).data()?.["tokens"] ?? []) as string[];
    if (tokens.length === 0) return;
    const res = await getMessaging().sendEachForMulticast({
      tokens,
      notification: { title: n.title, body: n.body ?? "" },
      data: { entityType: n.entityType ?? "", entityId: n.entityId ?? "" },
      webpush: { notification: { icon: "/icon-192.png", badge: "/icon-192.png" }, fcmOptions: { link: n.type === "money_to_collect_staff" ? "/payments" : n.entityType === "VisitIntake" && n.entityId ? `/bookings?estimateId=${encodeURIComponent(n.entityId)}` : n.entityType === "booking" && n.entityId ? `/bookings/${n.entityId}` : n.entityType === "Job" && n.entityId ? `/jobs/${n.entityId}` : "/" } },
    });
    const dead = tokens.filter((_, i) => {
      const c = res.responses[i]?.error?.code;
      return c === "messaging/registration-token-not-registered" || c === "messaging/invalid-registration-token";
    });
    // The alert is already sent here, so a fault in this tidy-up must not send it again.
    if (dead.length) await ref.set({ tokens: FieldValue.arrayRemove(...dead) }, { merge: true }).catch((e) => logger.warn("Old push tokens not removed", { error: String(e) }));
  },
);
