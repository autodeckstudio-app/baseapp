import { onCall, HttpsError } from "firebase-functions/v2/https";
import { changeMyBreaks, stillAtWork } from "../../lib/attendance-break.js";
import { shouldEnforceAppCheck } from "../../lib/environment.js";

// Starts a break on today's self attendance record. Only one open break at a
// time; the open break must be ended before checkout.
export const startAttendanceBreak = onCall({ region: "asia-south1" , enforceAppCheck: shouldEnforceAppCheck() }, async (request) => {
  const { docId, date, now } = await changeMyBreaks(request, "startedAt", (record, startedAt) => {
    if (record.checkOutAt !== null) {
      throw new HttpsError("failed-precondition", "Already checked out for today.");
    }
    stillAtWork(record);
    if (record.breaks.some((b) => b.endedAt === null)) {
      throw new HttpsError("already-exists", "A break is already in progress.");
    }
    return [...record.breaks, { startedAt, endedAt: null }];
  });
  return { id: docId, date, startedAt: now };
});
