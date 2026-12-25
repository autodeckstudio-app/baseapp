import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import type { SalaryPayment } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { shouldEnforceAppCheck } from "../../lib/environment.js";
import { extractUser, assertRole } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { writeAuditLog } from "../../middleware/audit.js";
import { undoSalarySchema } from "../../schemas/employee.js";
import { salaryRef } from "../../lib/salary.js";

/** Admin only: takes back a salary recorded by mistake, with its spending line. The full record stays in the history. */
export const undoSalary = onCall({ region: "asia-south1", enforceAppCheck: shouldEnforceAppCheck() }, async (request) => {
  const user = extractUser(request);
  assertRole(user, "admin");
  const data = validate(undoSalarySchema, request.data);
  await enforceRateLimit(subjectFrom(user), "staff.pay");
  const db = getFirestore(), ref = salaryRef(db, user.claims.tenantId, data.employeeId, data.month);
  await db.runTransaction(async (tx) => {
    const s = (await tx.get(ref)).data() as SalaryPayment | undefined;
    if (!s) throw new HttpsError("not-found", "This month is not marked paid.");
    tx.delete(ref);
    tx.delete(db.collection(COLLECTIONS.expenses()).doc(s.expenseId));
    writeAuditLog(tx, { action: "salary.undone", entityType: "Employee", entityId: s.employeeId, user, studioId: s.studioId, before: { ...s, name: s.employeeName }, after: { month: s.month } });
  });
  return { ok: true as const };
});
