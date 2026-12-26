// The owner's free hand on the Club and on gifts: one wash back on a plan, or 30 more days on a gift.
// No reason is asked. Who did it and when is saved, and the customer is told.
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import type { Gift, Membership } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { assertRole, assertTenant, extractUser } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { writeAuditLog } from "../../middleware/audit.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { shouldEnforceAppCheck } from "../../lib/environment.js";
import { hashGiftCode } from "../../lib/gift-code.js";
import { giveBackSchema } from "../../schemas/membership.js";

const MORE_DAYS = 30, DAY = 86_400_000;

export const giveBack = onCall({ region: "asia-south1", invoker: "public", enforceAppCheck: shouldEnforceAppCheck() }, async (request) => {
  const user = extractUser(request);
  assertRole(user, "admin");
  const data = validate(giveBackSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "gift.admin");
  const db = getFirestore(), nowMs = Date.now(), now = new Date(nowMs).toISOString();

  if (data.what === "wash") {
    const ref = db.collection(COLLECTIONS.memberships()).doc(data.membershipId);
    return db.runTransaction(async (tx) => {
      const m = (await tx.get(ref)).data() as Membership | undefined;
      if (!m) throw new HttpsError("not-found", "Plan not found.");
      assertTenant(user, m.tenantId);
      if (m.status !== "active") throw new HttpsError("failed-precondition", "This plan has ended.");
      if (m.washesUsed !== data.washesUsed) throw new HttpsError("aborted", "The washes changed. Look again.");
      const washesUsed = m.washesUsed - 1;
      tx.update(ref, { washesUsed, updatedAt: now });
      writeAuditLog(tx, { action: "membership.wash_restored", entityType: "Membership", entityId: ref.id, user, studioId: null, before: { washesUsed: m.washesUsed }, after: { washesUsed, byOffice: true } });
      return { washesUsed };
    });
  }

  const codeHash = hashGiftCode(data.code);
  const found = codeHash ? await db.collection(COLLECTIONS.gifts()).where("codeHash", "==", codeHash).limit(1).get() : null;
  const hit = found?.docs[0];
  if (!hit) throw new HttpsError("not-found", "No gift found for that code.");
  return db.runTransaction(async (tx) => {
    const g = (await tx.get(hit.ref)).data() as Gift;
    assertTenant(user, g.tenantId);
    if (g.status === "REDEEMED") throw new HttpsError("failed-precondition", "This gift is on a booking now.");
    if (g.status !== "ACTIVE") throw new HttpsError("failed-precondition", "This gift cannot be used any more.");
    const expiresAt = new Date(Math.max(nowMs, Date.parse(g.expiresAt ?? now)) + MORE_DAYS * DAY).toISOString();
    // After a late visit the customer has to message us to book. Giving days lets them book by themselves again.
    tx.update(hit.ref, { expiresAt, lateVisits: 0 });
    writeAuditLog(tx, { action: "gift.days_added", entityType: "Gift", entityId: hit.id, user, studioId: null, before: { expiresAt: g.expiresAt }, after: { expiresAt } });
    return { expiresAt, tail: g.codeTail };
  });
});
