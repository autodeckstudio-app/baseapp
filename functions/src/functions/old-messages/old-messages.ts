// Launch plan Phase 2: the retired per-job chat (jobMessages). No app reads or writes it any
// more. The owner exports it to a file from Admin, then deletes it. Both steps are superadmin
// only, limited to the caller's tenant, and audit-logged. Delete refuses to run unless the
// caller has exported at least as many messages as are left, so nothing goes unexported.
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { FieldPath, getFirestore } from "firebase-admin/firestore";
import { COLLECTIONS } from "@autodeck/database";
import { extractUser, assertRole } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { writeAuditLog } from "../../middleware/audit.js";
import { shouldEnforceAppCheck } from "../../lib/environment.js";
import {
  exportOldMessagesSchema,
  exportOldMessagesResponseSchema,
  deleteOldMessagesSchema,
  deleteOldMessagesResponseSchema,
  type ExportOldMessagesResponse,
  type DeleteOldMessagesResponse,
} from "../../schemas/system.js";

const EXPORT_PAGE = 500;
const DELETE_PAGE = 300;
const str = (v: unknown) => (typeof v === "string" ? v : "");

/** One page of the export, oldest id first. `total` is how many messages the tenant has. */
export const exportOldMessages = onCall(
  { region: "asia-south1", enforceAppCheck: shouldEnforceAppCheck(), timeoutSeconds: 120 },
  async (request): Promise<ExportOldMessagesResponse> => {
    const user = extractUser(request);
    assertRole(user, "superadmin");
    const { startAfter } = validate(exportOldMessagesSchema, request.data);
    const db = getFirestore();
    const base = db.collection(COLLECTIONS.jobMessages()).where("tenantId", "==", user.claims.tenantId);
    let q = base.orderBy(FieldPath.documentId()).limit(EXPORT_PAGE);
    if (startAfter) q = q.startAfter(startAfter);
    const [snap, count] = await Promise.all([q.get(), base.count().get()]);
    const rows = snap.docs.map((d) => {
      const m = d.data();
      return {
        id: d.id, createdAt: str(m["createdAt"]), studioId: str(m["studioId"]), jobId: str(m["jobId"]),
        customerId: str(m["customerId"]), sender: str(m["sender"]), senderName: str(m["senderName"]), text: str(m["text"]),
      };
    });
    const next = snap.size === EXPORT_PAGE ? (snap.docs[snap.docs.length - 1]?.id ?? null) : null;
    await db.runTransaction(async (tx) => {
      writeAuditLog(tx, {
        action: "data.old_messages_exported", entityType: "JobMessage", entityId: "jobMessages", user, studioId: null,
        after: { exported: rows.length }, metadata: { startAfter: startAfter ?? null, total: count.data().count },
      });
    });
    return exportOldMessagesResponseSchema.parse({ rows, next, total: count.data().count });
  },
);

/** Deletes one page of the tenant's old messages. Call again until `remaining` is 0. */
export const deleteOldMessages = onCall(
  { region: "asia-south1", enforceAppCheck: shouldEnforceAppCheck(), timeoutSeconds: 120 },
  async (request): Promise<DeleteOldMessagesResponse> => {
    const user = extractUser(request);
    assertRole(user, "superadmin");
    const { exportedCount } = validate(deleteOldMessagesSchema, request.data);
    const db = getFirestore();
    const base = db.collection(COLLECTIONS.jobMessages()).where("tenantId", "==", user.claims.tenantId);
    const before = (await base.count().get()).data().count;
    if (before > exportedCount) {
      throw new HttpsError("failed-precondition", "There are more messages than were downloaded. Download them again first.");
    }
    const snap = await base.orderBy(FieldPath.documentId()).limit(DELETE_PAGE).get();
    if (!snap.empty) {
      const batch = db.batch();
      for (const d of snap.docs) batch.delete(d.ref);
      await batch.commit();
    }
    await db.runTransaction(async (tx) => {
      writeAuditLog(tx, {
        action: "data.old_messages_deleted", entityType: "JobMessage", entityId: "jobMessages", user, studioId: null,
        before: { count: before }, after: { deleted: snap.size }, metadata: { exportedCount },
      });
    });
    return deleteOldMessagesResponseSchema.parse({ deleted: snap.size, remaining: Math.max(0, before - snap.size) });
  },
);
