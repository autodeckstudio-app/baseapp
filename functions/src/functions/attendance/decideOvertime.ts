import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import type { AttendanceRecord, Overtime } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { shouldEnforceAppCheck } from "../../lib/environment.js";
import { extractUser, assertRole } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { writeAuditLog } from "../../middleware/audit.js";
import { decideOvertimeSchema } from "../../schemas/attendance.js";
import { rosterRecordById } from "../../lib/roster.js";
import { assertMonthOpen } from "../../lib/salary.js";
import { attendanceId } from "../../lib/staff-days.js";

/** Admin only: yes or no to extra time someone asked for, or adds it for them. The office can change the time. */
export const decideOvertime = onCall({ region: "asia-south1", enforceAppCheck: shouldEnforceAppCheck() }, async (request) => {
  const user = extractUser(request);
  assertRole(user, "admin");
  const data = validate(decideOvertimeSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "attendance.mark");
  const e = await rosterRecordById(user, data.employeeId), db = getFirestore(), now = new Date().toISOString();
  const ref = db.collection(COLLECTIONS.attendance()).doc(attendanceId(e, data.date));
  const overtime = await db.runTransaction(async (tx) => {
    const day = (await tx.get(ref)).data() as AttendanceRecord | undefined;
    await assertMonthOpen(tx, db, e, data.date.slice(0, 7));
    if (!day?.checkInAt) throw new HttpsError("failed-precondition", "Add the time they came and left that day first.");
    const was = day.overtime ?? null, minutes = data.minutes ?? was?.minutes;
    if (!minutes) throw new HttpsError("invalid-argument", "Say how much extra time.");
    const next: Overtime = { minutes, note: data.note ?? was?.note ?? "", status: data.yes ? "approved" : "declined", askedAt: was?.askedAt ?? null, decidedAt: now };
    tx.update(ref, { overtime: next, updatedAt: now });
    writeAuditLog(tx, { action: "attendance.overtime_decided", entityType: "attendance", entityId: ref.id, user, studioId: day.studioId, before: { overtime: was }, after: { name: e.name, date: data.date, minutes, status: next.status }, metadata: { toUid: e.authUid } });
    return next;
  });
  return { date: data.date, overtime };
});
