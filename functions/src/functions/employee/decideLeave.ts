import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import { datesBetween, weekdayOf, type AttendanceRecord, type Employee, type LeaveAsk, type StudioConfig } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { shouldEnforceAppCheck } from "../../lib/environment.js";
import { extractUser, assertRole } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { writeAuditLog } from "../../middleware/audit.js";
import { decideLeaveSchema } from "../../schemas/attendance.js";
import { attendanceId } from "../../lib/staff-days.js";

/** Admin only: yes (paid or not) or no to days off. A yes fills in those days, so nobody marks them again by hand. */
export const decideLeave = onCall({ region: "asia-south1", enforceAppCheck: shouldEnforceAppCheck() }, async (request) => {
  const user = extractUser(request);
  assertRole(user, "admin");
  const data = validate(decideLeaveSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "attendance.mark");
  const db = getFirestore(), ref = db.collection(COLLECTIONS.staffLeave()).doc(data.id), now = new Date().toISOString();
  return db.runTransaction(async (tx) => {
    const ask = (await tx.get(ref)).data() as LeaveAsk | undefined;
    if (!ask || ask.tenantId !== user.claims.tenantId) throw new HttpsError("not-found", "This is no longer waiting.");
    if (ask.status !== "asked") throw new HttpsError("aborted", "This was already answered.");
    const [person, studio] = await Promise.all([tx.get(db.collection(COLLECTIONS.employees()).doc(ask.employeeId)), tx.get(db.collection(COLLECTIONS.studioConfig()).doc(ask.studioId))]);
    const e = person.data() as Employee | undefined, holidays = (studio.data() as StudioConfig | undefined)?.holidays ?? [];
    let filled = 0;
    if (data.answer !== "declined") {
      if (!e?.active) throw new HttpsError("failed-precondition", "This person is not on the team now.");
      // Their weekly day off and studio holidays are free anyway.
      const dates = datesBetween(ask.from, ask.to).filter((d) => !holidays.includes(d) && weekdayOf(d) !== e.pay?.dayOff);
      const days = dates.map((date) => ({ date, ref: db.collection(COLLECTIONS.attendance()).doc(attendanceId({ tenantId: ask.tenantId, id: ask.employeeId }, date)) }));
      const have = days.length ? await tx.getAll(...days.map((d) => d.ref)) : [];
      days.forEach((d, i) => {
        // A day they came in anyway stays a day at work.
        if ((have[i]?.data() as AttendanceRecord | undefined)?.checkInAt) return;
        const record: AttendanceRecord = { id: d.ref.id, tenantId: ask.tenantId, studioId: ask.studioId, employeeId: ask.employeeId, employeeAuthUid: ask.employeeAuthUid, date: d.date, status: data.answer === "paid" ? "ON_LEAVE" : "ABSENT", checkInAt: null, checkOutAt: null, breaks: [], workedMinutes: 0, notes: ask.note || null, markedBy: user.uid, createdAt: now, updatedAt: now };
        tx.set(d.ref, record);
        filled++;
      });
    }
    tx.update(ref, { status: data.answer, decidedAt: now });
    writeAuditLog(tx, { action: "staff.leave_decided", entityType: "Employee", entityId: ask.employeeId, user, studioId: ask.studioId, before: { status: "asked" }, after: { name: ask.name, from: ask.from, to: ask.to, status: data.answer }, metadata: { toUid: ask.employeeAuthUid, days: filled } });
    return { id: ask.id, status: data.answer, days: filled };
  });
});
