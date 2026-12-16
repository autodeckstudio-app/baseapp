// Settings: which phone alerts the customer wants. Stored on the customer's own
// profile (the rules allow the customer to change notificationPrefs only).
import { doc, getDoc, updateDoc } from "firebase/firestore";
import { COLLECTIONS } from "@autodeck/database";
import { NOTIFICATION_TOPICS, type NotificationTopic, type NotificationTopicPrefs } from "@autodeck/core";
import { db } from "./firebase";

export type NotificationPrefs = { push: boolean; quietMode: boolean; topics: NotificationTopicPrefs };

export const TOPIC_ROWS: { key: NotificationTopic; title: string; detail: string }[] = [
  { key: "visits", title: "Visit updates", detail: "Each stage while we work" },
  { key: "reminders", title: "Reminders", detail: "Wash due, papers, coatings" },
  { key: "quotes", title: "Quotes and bills", detail: "When something needs you" },
  { key: "offers", title: "Offers", detail: "A few a month at most" },
];

/** Reads stored prefs; anything missing or malformed counts as on. */
export function normalisePrefs(raw: unknown): NotificationPrefs {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const t = (r["topics"] && typeof r["topics"] === "object" ? r["topics"] : {}) as Record<string, unknown>;
  const topics = Object.fromEntries(NOTIFICATION_TOPICS.map((k) => [k, t[k] !== false])) as NotificationTopicPrefs;
  return { push: r["push"] !== false, quietMode: r["quietMode"] === true, topics };
}

export async function loadNotificationPrefs(customerId: string): Promise<NotificationPrefs> {
  const snap = await getDoc(doc(db, COLLECTIONS.customers(), customerId));
  return normalisePrefs(snap.data()?.["notificationPrefs"]);
}

export async function saveNotificationPrefs(customerId: string, prefs: NotificationPrefs): Promise<void> {
  await updateDoc(doc(db, COLLECTIONS.customers(), customerId), {
    notificationPrefs: { push: prefs.push, quietMode: prefs.quietMode, topics: { ...prefs.topics } },
    updatedAt: new Date().toISOString(),
  });
}
