// Phase 2C notification architecture: AuditLog is the sole authoritative
// event source. This Firestore trigger fires on every new audit entry, maps
// it to a customer notification (or no-ops if the action has no customer
// notification), and writes the Notification document. No client ever
// triggers a notification directly, and there is no second event bus.
//
// Idempotency: the Notification document ID is the auditLogId itself
// (matches event.params.logId — the document path, not trusted document
// content). Firestore triggers deliver at-least-once; `.create()` throws
// ALREADY_EXISTS (gRPC code 6) on a redelivered event, which is treated as
// a benign idempotent no-op rather than an error. That makes it safe to
// retry: without `retry` one short database fault would lose the message.
import { onDocumentCreated } from "firebase-functions/v2/firestore";
import { getFirestore } from "firebase-admin/firestore";
import type { AuditLog, Notification } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { withWords } from "../../lib/customer-words.js";
import { giveEarnedGifts } from "../../lib/earned-gifts.js";
import { buildNotification, buildStaffAlerts } from "../../lib/notification-events.js";

const FIRESTORE_ALREADY_EXISTS = 6;

export const onAuditLogCreated = onDocumentCreated(
  { document: "auditLog/{logId}", region: "asia-south1", retry: true },
  async (event) => {
    const snap = event.data;
    if (!snap) return;

    const log = snap.data() as AuditLog;
    const logId = event.params.logId;
    const db = getFirestore();

    await giveEarnedGifts(db, log);
    const draft = await buildNotification(db, log);
    // Staff alerts (e.g. every price edit alerts the office admins) fan out
    // alongside the customer notification; either or both may exist.
    const staffDrafts = await buildStaffAlerts(db, log);
    const drafts = [...(draft ? [draft] : []), ...staffDrafts];
    if (drafts.length === 0) return;

    for (const d of drafts) {
      // Invoice bills use a per-invoice key so re-issued audit events never duplicate the bill notification.
      const notificationId = d.dedupeKey ?? logId;
      const notification: Notification = {
        id: notificationId,
        tenantId: log.tenantId,
        userId: d.userId,
        auditLogId: logId,
        type: d.type,
        title: d.title,
        body: d.body,
        entityType: d.entityType,
        entityId: d.entityId,
        createdAt: new Date().toISOString(),
        readAt: null,
      };

      try {
        await db.collection(COLLECTIONS.notifications()).doc(notificationId).create(await withWords(db, notification));
      } catch (err) {
        const code = (err as { code?: number }).code;
        if (code === FIRESTORE_ALREADY_EXISTS) continue;
        throw err;
      }
    }
  },
);
