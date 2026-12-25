import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import { extractUser, assertRole } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { getEmployeeAttendanceSchema } from "../../schemas/attendance.js";
import { rosterRecordFor, rosterRecordById } from "../../lib/roster.js";
import { readMonth } from "../../lib/staff-days.js";
import { shouldEnforceAppCheck } from "../../lib/environment.js";

// One employee's attendance for a calendar month ("YYYY-MM"). Staff may read
// their own history; reading anyone else's requires admin (or superadmin).
export const getEmployeeAttendance = onCall({ region: "asia-south1" , enforceAppCheck: shouldEnforceAppCheck() }, async (request) => {
  const user = extractUser(request);
  assertRole(user, "studio", "admin");
  const data = validate(getEmployeeAttendanceSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "attendance.readEmployee");

  const isAdmin = user.claims.role === "admin";
  if (!isAdmin) {
    const roster = await rosterRecordFor(user);
    if (roster.id !== data.employeeId) {
      throw new HttpsError("permission-denied", "Staff can only read their own attendance.");
    }
  } else {
    await rosterRecordById(user, data.employeeId);
  }

  return { records: await readMonth(getFirestore(), { tenantId: user.claims.tenantId, id: data.employeeId }, data.month), month: data.month };
});
