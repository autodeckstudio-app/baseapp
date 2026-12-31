import { onCall, HttpsError } from "firebase-functions/v2/https";
import { changeMyBreaks, stillAtWork } from "../../lib/attendance-break.js";
import { shouldEnforceAppCheck } from "../../lib/environment.js";

// Ends the open break on today's self attendance record.
export const endAttendanceBreak = onCall({ region: "asia-south1" , enforceAppCheck: shouldEnforceAppCheck() }, async (request) => {
  const { docId, date, now } = await changeMyBreaks(request, "endedAt", (record, endedAt) => {
    stillAtWork(record);
    const openIndex = record.breaks.findIndex((b) => b.endedAt === null);
    if (openIndex === -1) {
      throw new HttpsError("failed-precondition", "No break is in progress.");
    }
    return record.breaks.map((b, i) => (i === openIndex ? { ...b, endedAt } : b));
  });
  return { id: docId, date, endedAt: now };
});
