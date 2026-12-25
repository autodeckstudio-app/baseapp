import { onCall } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import type { LeaveAsk, MyMonth } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { shouldEnforceAppCheck } from "../../lib/environment.js";
import { extractUser, assertRole } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { getMyMonthSchema } from "../../schemas/employee.js";
import { rosterRecordFor } from "../../lib/roster.js";
import { carsByPerson, staffMonth } from "../../lib/salary.js";
import { studioDate } from "../../lib/staff-days.js";

/** The caller's own days, salary, extra time and days off. Who it is about comes from the sign-in, never from the app. */
export const getMyMonth = onCall({ region: "asia-south1", enforceAppCheck: shouldEnforceAppCheck() }, async (request): Promise<MyMonth> => {
  const user = extractUser(request);
  assertRole(user, "studio");
  const { month } = validate(getMyMonthSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "staff.ask");
  const e = await rosterRecordFor(user), db = getFirestore(), today = studioDate();
  const [mine, asks] = await Promise.all([carsByPerson(db, e.tenantId, month).then((cars) => staffMonth(db, e, month, cars.get(e.id) ?? 0)), db.collection(COLLECTIONS.staffLeave()).where("employeeId", "==", e.id).get()]);
  const leave = asks.docs.map((d) => d.data() as LeaveAsk).filter((l) => l.tenantId === e.tenantId && l.to >= today).sort((a, b) => a.from.localeCompare(b.from));
  return { month, today, mine, leave };
});
