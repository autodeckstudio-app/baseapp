import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import { datesBetween, LEAVE_MAX_DAYS, type LeaveAsk } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { shouldEnforceAppCheck } from "../../lib/environment.js";
import { extractUser, assertRole } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { writeAuditLog } from "../../middleware/audit.js";
import { askLeaveSchema } from "../../schemas/attendance.js";
import { rosterRecordFor } from "../../lib/roster.js";
import { studioDate } from "../../lib/staff-days.js";

/** Someone asks for days off. The days are free only after the office says yes. */
export const askLeave = onCall({ region: "asia-south1", enforceAppCheck: shouldEnforceAppCheck() }, async (request) => {
  const user = extractUser(request);
  assertRole(user, "studio");
  const data = validate(askLeaveSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "staff.ask");
  const e = await rosterRecordFor(user), db = getFirestore();
  if (data.from < studioDate()) throw new HttpsError("invalid-argument", "Pick today or a later day.");
  if (datesBetween(data.from, data.to).at(-1) !== data.to || datesBetween(data.from, data.to).length > LEAVE_MAX_DAYS) throw new HttpsError("invalid-argument", "That is a long time off. Talk to the office first.");
  if (!e.studioId) throw new HttpsError("failed-precondition", "No studio is set for you yet.");
  // The first day is part of the id, so tapping twice asks once.
  const ref = db.collection(COLLECTIONS.staffLeave()).doc(`${e.tenantId}__${e.id}__${data.from}`);
  const ask: LeaveAsk = { id: ref.id, tenantId: e.tenantId, studioId: e.studioId, employeeId: e.id, employeeAuthUid: e.authUid, name: e.name, from: data.from, to: data.to, note: data.note ?? "", status: "asked", askedAt: new Date().toISOString(), decidedAt: null };
  await db.runTransaction(async (tx) => {
    const was = (await tx.get(ref)).data() as LeaveAsk | undefined;
    if (was && (was.status === "paid" || was.status === "unpaid")) throw new HttpsError("already-exists", "The office already said yes to these days.");
    tx.set(ref, ask);
    writeAuditLog(tx, { action: "staff.leave_asked", entityType: "Employee", entityId: e.id, user, studioId: e.studioId, before: was ? { to: was.to, status: was.status } : null, after: { name: e.name, from: ask.from, to: ask.to, note: ask.note } });
  });
  return { ask };
});
