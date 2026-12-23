// Keeps the customer copies of bookings and payments in sync (launch plan Phase 2).
// The staff record stays the source of truth; the copy is rebuilt on every write and
// removed when the staff record is removed. See lib/customer-copy.ts for what is left out.
import { onDocumentWritten } from "firebase-functions/v2/firestore";
import { onCall } from "firebase-functions/v2/https";
import { FieldPath, getFirestore } from "firebase-admin/firestore";
import { COLLECTIONS } from "@autodeck/database";
import { customerApprovalCopy, customerBookingCopy, customerPaperCopy, customerPaymentCopy } from "../../lib/customer-copy.js";
import { extractUser, assertRole } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { writeAuditLog } from "../../middleware/audit.js";
import { shouldEnforceAppCheck } from "../../lib/environment.js";
import { backfillCustomerCopiesSchema, backfillCustomerCopiesResponseSchema, type BackfillCustomerCopiesResponse } from "../../schemas/system.js";

type Doc = Record<string, unknown>;
const KINDS = {
  bookings: { source: () => COLLECTIONS.bookings(), copy: () => COLLECTIONS.customerBookings(), clean: customerBookingCopy },
  payments: { source: () => COLLECTIONS.payments(), copy: () => COLLECTIONS.customerPayments(), clean: customerPaymentCopy },
  approvals: { source: () => COLLECTIONS.approvals(), copy: () => COLLECTIONS.customerApprovals(), clean: customerApprovalCopy },
  papers: { source: () => COLLECTIONS.papers(), copy: () => COLLECTIONS.customerPapers(), clean: customerPaperCopy },
} as const;

/**
 * Rebuilds one copy from the staff record as it is now, not from the event. Events can arrive late,
 * twice or out of order; an older one must never put an older copy back. Reading both in one
 * transaction makes the last writer always the newest state.
 */
export async function syncCustomerCopy(kind: keyof typeof KINDS, id: string): Promise<void> {
  const k = KINDS[kind];
  const db = getFirestore();
  const ref = db.collection(k.copy()).doc(id);
  await db.runTransaction(async (tx) => {
    const now = (await tx.get(db.collection(k.source()).doc(id))).data() as Doc | undefined;
    if (!now) tx.delete(ref);
    else tx.set(ref, k.clean(now));
  });
}

export const onBookingWrittenCustomerCopy = onDocumentWritten(
  { document: "bookings/{id}", region: "asia-south1", retry: true },
  async (event) => syncCustomerCopy("bookings", event.params.id),
);

export const onPaymentWrittenCustomerCopy = onDocumentWritten(
  { document: "payments/{id}", region: "asia-south1", retry: true },
  async (event) => syncCustomerCopy("payments", event.params.id),
);

export const onApprovalWrittenCustomerCopy = onDocumentWritten(
  { document: "approvals/{id}", region: "asia-south1", retry: true },
  async (event) => syncCustomerCopy("approvals", event.params.id),
);

export const onPaperWrittenCustomerCopy = onDocumentWritten(
  { document: "papers/{id}", region: "asia-south1", retry: true },
  async (event) => syncCustomerCopy("papers", event.params.id),
);

const PAGE = 300;

/** One page of the one-time fill for records written before the trigger existed. Safe to repeat. */
export const backfillCustomerCopies = onCall(
  { region: "asia-south1", enforceAppCheck: shouldEnforceAppCheck(), timeoutSeconds: 300 },
  async (request): Promise<BackfillCustomerCopiesResponse> => {
    const user = extractUser(request);
    assertRole(user, "admin");
    const { kind, startAfter } = validate(backfillCustomerCopiesSchema, request.data);
    const k = KINDS[kind];
    const db = getFirestore();
    let q = db.collection(k.source()).orderBy(FieldPath.documentId()).limit(PAGE);
    if (startAfter) q = q.startAfter(startAfter);
    const snap = await q.get();
    if (snap.empty) return backfillCustomerCopiesResponseSchema.parse({ written: 0, next: null });
    const batch = db.batch();
    for (const d of snap.docs) batch.set(db.collection(k.copy()).doc(d.id), k.clean(d.data()));
    await batch.commit();
    const last = snap.docs[snap.docs.length - 1]?.id ?? null;
    const next = snap.size === PAGE ? last : null;
    await db.runTransaction(async (tx) => {
      writeAuditLog(tx, {
        action: "data.customer_copies_backfilled", entityType: "CustomerCopy", entityId: kind, user, studioId: null,
        after: { written: snap.size }, metadata: { kind, startAfter: startAfter ?? null, last },
      });
    });
    return backfillCustomerCopiesResponseSchema.parse({ written: snap.size, next });
  },
);
