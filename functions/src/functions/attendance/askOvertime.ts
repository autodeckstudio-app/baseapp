import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import { OVERTIME_DAYS_BACK, type AttendanceRecord, type Overtime } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { shouldEnforceAppCheck } from "../../lib/environment.js";
import { extractUser, assertRole } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { writeAuditLog } from "../../middleware/audit.js";
import { askOvertimeSchema } from "../../schemas/attendance.js";
import { rosterRecordFor } from "../../lib/roster.js";
import { assertMonthOpen } from "../../lib/salary.js";
import { attendanceId, studioDate } from "../../lib/staff-days.js";

/** Someone adds extra time to a day they worked. It counts for pay only after the office says yes. */
export const askOvertime = onCall({ region: "asia-south1", enforceAppCheck: shouldEnforceAppCheck() }, async (request) => {
  const user = extractUser(request);
  assertRole(user, "studio");
  const data = validate(askOvertimeSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "staff.ask");
  const e = await rosterRecordFor(user), db = getFirestore(), now = new Date().toISOString();
  const oldest = studioDate(new Date(Date.now() - OVERTIME_DAYS_BACK * 86_400_000));
  if (data.date > studioDate() || data.date < oldest) throw new HttpsError("invalid-argument", "Extra time can be added for the past week. Ask the office for an older day.");
  const ref = db.collection(COLLECTIONS.attendance()).doc(attendanceId(e, data.date));
  const overtime: Overtime = { minutes: data.minutes, note: data.note, status: "asked", askedAt: now, decidedAt: null };
  await db.runTransaction(async (tx) => {
    const day = (await tx.get(ref)).data() as AttendanceRecord | undefined;
    await assertMonthOpen(tx, db, e, data.date.slice(0, 7));
    if (!day?.checkInAt) throw new HttpsError("failed-precondition", "You were not checked in that day. Ask the office to add it first.");
    if (day.overtime?.status === "approved") throw new HttpsError("failed-precondition", "The office already said yes to extra time that day.");
    tx.update(ref, { overtime, updatedAt: now });
    writeAuditLog(tx, { action: "attendance.overtime_asked", entityType: "attendance", entityId: ref.id, user, studioId: day.studioId, before: { overtime: day.overtime ?? null }, after: { name: e.name, date: data.date, minutes: data.minutes, note: data.note } });
  });
  return { date: data.date, overtime };
});
