import { getFirestore } from "firebase-admin/firestore";
import { HttpsError, type CallableRequest } from "firebase-functions/v2/https";
import { leftAt, type AttendanceRecord } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { extractUser, assertRole } from "../middleware/auth.js";
import { writeAuditLog } from "../middleware/audit.js";
import { enforceRateLimit, subjectFrom } from "../middleware/rateLimit.js";
import { rosterRecordFor } from "./roster.js";
import { utcToLocalDate } from "./schedule.js";

/** Refuses once the studio has closed for the day. */
export function stillAtWork(record: AttendanceRecord): void {
  if (leftAt(record, Date.now())) throw new HttpsError("already-exists", "Your day ended when the studio closed. For more time, add extra hours.");
}

/** Starting and ending a break change the same thing: today's own attendance record, for someone who has checked in. */
export async function changeMyBreaks(
  request: CallableRequest,
  field: "startedAt" | "endedAt",
  change: (record: AttendanceRecord, now: string) => AttendanceRecord["breaks"],
): Promise<{ docId: string; date: string; now: string }> {
  const user = extractUser(request);
  assertRole(user, "studio", "admin");
  await enforceRateLimit(subjectFrom(user), "attendance.break");

  const roster = await rosterRecordFor(user);
  const db = getFirestore();
  const now = new Date().toISOString();
  const date = utcToLocalDate(new Date(), "Asia/Kolkata");
  const docId = `${roster.tenantId}__${roster.id}__${date}`;
  const ref = db.collection(COLLECTIONS.attendance()).doc(docId);

  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) {
      throw new HttpsError("failed-precondition", "No check-in found for today.");
    }
    const record = snap.data() as AttendanceRecord;
    if (!record.checkInAt) {
      throw new HttpsError("failed-precondition", "Check in before starting a break or checking out.");
    }
    tx.update(ref, { breaks: change(record, now), markedBy: user.uid, updatedAt: now });
    writeAuditLog(tx, {
      action: field === "startedAt" ? "attendance.break_started" : "attendance.break_ended",
      entityType: "attendance",
      entityId: docId,
      user,
      studioId: record.studioId,
      after: { [field]: now },
    });
  });
  return { docId, date, now };
}
