import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import { getAuth } from "firebase-admin/auth";
import type { Employee } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { shouldEnforceAppCheck } from "../../lib/environment.js";
import { extractUser, assertRole } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { writeAuditLog } from "../../middleware/audit.js";
import { restoreStaffMemberSchema } from "../../schemas/employee.js";
import { isPinAccount } from "../../lib/staff-pin.js";

/** Admin only. Brings back someone who was removed, with their old days and cars. They need a new PIN to sign in. */
export const restoreStaffMember = onCall({ region: "asia-south1", enforceAppCheck: shouldEnforceAppCheck() }, async (request) => {
  const user = extractUser(request);
  assertRole(user, "admin");
  const data = validate(restoreStaffMemberSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "employee.update");
  const db = getFirestore(), staff = db.collection(COLLECTIONS.employees()), ref = staff.doc(data.employeeId);
  const e = await db.runTransaction(async (tx) => {
    const was = (await tx.get(ref)).data() as Employee | undefined;
    if (!was || was.tenantId !== user.claims.tenantId) throw new HttpsError("not-found", "Staff member not found.");
    if (was.erasedAt) throw new HttpsError("failed-precondition", "They were deleted for good. Add them again.");
    if (was.active) return was;
    if (was.role !== "studio") throw new HttpsError("failed-precondition", "Only team staff can be brought back.");
    for (const field of ["phoneKey", "phone"]) {
      const key = was.phoneKey ?? was.phone;
      if (key && !(await tx.get(staff.where(field, "==", key).where("active", "==", true).limit(1))).empty) throw new HttpsError("already-exists", "Someone else on the team uses this mobile now.");
    }
    tx.update(ref, { active: true, terminatedAt: null, pinSet: false, updatedAt: new Date().toISOString() });
    writeAuditLog(tx, { action: "employee.restored", entityType: "Employee", entityId: was.id, user, studioId: was.studioId, before: { name: was.name, active: false }, after: { name: was.name, active: true } });
    return was;
  });
  if (isPinAccount(e)) await getAuth().updateUser(e.authUid, { disabled: false }).catch(() => undefined);
  return { employeeId: e.id };
});
