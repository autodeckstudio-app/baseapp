import { onCall } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import type { Employee } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { shouldEnforceAppCheck } from "../../lib/environment.js";
import { extractUser, assertRole } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { getStaffPaySchema } from "../../schemas/employee.js";
import { staffMonth } from "../../lib/salary.js";
import { studioDate } from "../../lib/staff-days.js";

/** Admin only: days, pay and advances of everyone who worked in a month, those who left included. */
export const getStaffPay = onCall({ region: "asia-south1", enforceAppCheck: shouldEnforceAppCheck() }, async (request) => {
  const user = extractUser(request);
  assertRole(user, "admin");
  const { month } = validate(getStaffPaySchema, request.data);
  await enforceRateLimit(subjectFrom(user), "staff.pay");
  const db = getFirestore();
  const people = (await db.collection(COLLECTIONS.employees()).where("tenantId", "==", user.claims.tenantId).get()).docs.map((d) => d.data() as Employee)
    .filter((e) => e.role === "studio" && e.studioId && (e.active || (e.terminatedAt && studioDate(new Date(e.terminatedAt)).slice(0, 7) >= month)) && studioDate(new Date(e.createdAt)).slice(0, 7) <= month);
  return { month, today: studioDate(), people: (await Promise.all(people.map((e) => staffMonth(db, e, month)))).sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name)) };
});
