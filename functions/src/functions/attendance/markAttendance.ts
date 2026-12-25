import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import { countedMinutes, type AttendanceBreak, type AttendanceRecord } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { extractUser, assertRole } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { writeAuditLog } from "../../middleware/audit.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { markAttendanceSchema } from "../../schemas/attendance.js";
import { rosterRecordById } from "../../lib/roster.js";
import { atClock, breaksWithin, readOpenHours, studioDate } from "../../lib/staff-days.js";
import { shouldEnforceAppCheck } from "../../lib/environment.js";

const timesOf = (c: Partial<AttendanceRecord>) => (c.checkInAt ? { checkInAt: c.checkInAt, checkOutAt: c.checkOutAt ?? null, workedMinutes: c.workedMinutes ?? 0 } : {});

// Admin-only: record or correct an employee's day: the kind of day (ABSENT /
// ON_LEAVE / HALF_DAY / PRESENT) and, when given, the time they came and left.
// Without times, recorded check-in/out times stay as they are. Hours are always
// worked out here, and a day the system closed counts as looked at once saved.
export const markAttendance = onCall({ region: "asia-south1" , enforceAppCheck: shouldEnforceAppCheck() }, async (request) => {
  const user = extractUser(request);
  assertRole(user, "admin");
  const data = validate(markAttendanceSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "attendance.mark");

  const employee = await rosterRecordById(user, data.employeeId);
  if (employee.studioId === null) {
    throw new HttpsError(
      "failed-precondition",
      "Tenant admins are not studio-scoped — attendance is recorded per studio.",
    );
  }

  const db = getFirestore();
  const now = new Date().toISOString();
  const docId = `${employee.tenantId}__${employee.id}__${data.date}`;
  const ref = db.collection(COLLECTIONS.attendance()).doc(docId);

  const today = studioDate();
  if (data.times && data.date > today) throw new HttpsError("invalid-argument", "This day has not started yet.");
  const from = data.times ? atClock(data.date, data.times.in) : 0, to = data.times?.out ? atClock(data.date, data.times.out) : null;
  if (to !== null && to <= from) throw new HttpsError("invalid-argument", "They cannot leave before they came.");
  if (data.times && to === null && data.date !== today) throw new HttpsError("invalid-argument", "Add the time they left.");
  if (Math.max(from, to ?? 0) > Date.now()) throw new HttpsError("invalid-argument", "That time is still to come.");
  const hours = data.times ? await readOpenHours(db, employee.studioId, data.date) : { opensAt: null, closesAt: null };
  const corrected = (breaks: AttendanceBreak[]) => {
    if (!data.times) return {};
    const kept = to === null ? breaks.filter((b) => Date.parse(b.startedAt) >= from) : breaksWithin(breaks, from, to);
    const day = { ...hours, checkInAt: new Date(from).toISOString(), checkOutAt: to === null ? null : new Date(to).toISOString(), breaks: kept };
    return { ...day, workedMinutes: to === null ? 0 : countedMinutes(day, to), autoClosed: false, correctedAt: now };
  };

  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (snap.exists) {
      const before = snap.data() as AttendanceRecord;
      tx.update(ref, {
        ...corrected(before.breaks),
        status: data.status,
        notes: data.notes ?? before.notes,
        markedBy: user.uid,
        updatedAt: now,
      });
      writeAuditLog(tx, {
        action: data.times ? "attendance.corrected" : "attendance.marked",
        entityType: "attendance",
        entityId: docId,
        user,
        studioId: before.studioId,
        before: { status: before.status, ...(data.times ? { checkInAt: before.checkInAt, checkOutAt: before.checkOutAt, workedMinutes: before.workedMinutes } : {}) },
        after: { name: employee.name ?? "", date: data.date, status: data.status, ...timesOf(corrected(before.breaks)) },
      });
    } else {
      const record: AttendanceRecord = {
        id: docId,
        tenantId: employee.tenantId,
        studioId: employee.studioId!,
        employeeId: employee.id,
        employeeAuthUid: employee.authUid,
        date: data.date,
        status: data.status,
        checkInAt: null,
        checkOutAt: null,
        breaks: [],
        workedMinutes: 0,
        ...corrected([]),
        notes: data.notes ?? null,
        markedBy: user.uid,
        createdAt: now,
        updatedAt: now,
      };
      tx.set(ref, record);
      writeAuditLog(tx, {
        action: data.times ? "attendance.corrected" : "attendance.marked",
        entityType: "attendance",
        entityId: docId,
        user,
        studioId: employee.studioId,
        after: { name: employee.name ?? "", date: data.date, status: data.status, ...timesOf(corrected([])) },
      });
    }
  });

  return { id: docId, date: data.date, status: data.status };
});
