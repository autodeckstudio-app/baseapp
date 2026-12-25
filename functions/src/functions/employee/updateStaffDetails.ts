import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import { getAuth } from "firebase-admin/auth";
import { workTeam, type Employee } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { shouldEnforceAppCheck } from "../../lib/environment.js";
import { extractUser, assertRole } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { writeAuditLog } from "../../middleware/audit.js";
import { updateStaffDetailsSchema } from "../../schemas/employee.js";

/** Admin only. Corrects a name, says what someone does, or sets salary, day off and first paid day. Past salaries stay as they were paid. */
export const updateStaffDetails = onCall({ region: "asia-south1", enforceAppCheck: shouldEnforceAppCheck() }, async (request) => {
  const user = extractUser(request);
  assertRole(user, "admin");
  const data = validate(updateStaffDetailsSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "employee.update");
  const db = getFirestore(), ref = db.collection(COLLECTIONS.employees()).doc(data.employeeId);
  const renamed = await db.runTransaction(async (tx) => {
    const e = (await tx.get(ref)).data() as Employee | undefined;
    if (!e || e.tenantId !== user.claims.tenantId) throw new HttpsError("not-found", "Staff member not found.");
    const name = data.name !== undefined && data.name !== e.name ? data.name : null;
    // Cars they have now show the new name. Finished work keeps the name it was done under.
    const cars = name ? (await tx.get(db.collection(COLLECTIONS.jobs()).where("assignedEmployeeId", "==", e.id))).docs.filter((d) => !["DELIVERED", "CANCELLED"].includes(d.data()["status"] as string)) : [];
    const work = data.work !== undefined && (data.work !== (e.work ?? null) || (e.team ?? "both") !== workTeam(data.work)) ? { work: data.work, team: workTeam(data.work) } : null;
    if (!name && !data.pay && !work) return null;
    const now = new Date().toISOString();
    tx.update(ref, { ...(name ? { name } : {}), ...(data.pay ? { pay: data.pay } : {}), ...(work ?? {}), updatedAt: now });
    for (const d of cars) tx.update(d.ref, { leadName: name });
    const log = { entityType: "Employee", entityId: e.id, user, studioId: e.studioId };
    if (name) writeAuditLog(tx, { action: "employee.renamed", ...log, before: { name: e.name }, after: { name } });
    if (work) writeAuditLog(tx, { action: "employee.team_changed", ...log, before: { name: e.name, work: e.work ?? null, team: e.team ?? "both" }, after: { name: name ?? e.name, ...work } });
    if (data.pay) writeAuditLog(tx, { action: "employee.pay_changed", ...log, before: { name: e.name, pay: e.pay ?? null }, after: { name: name ?? e.name, pay: data.pay } });
    return name ? e.authUid : null;
  });
  // Ticks they make from now on carry the new name once their app signs in again.
  if (renamed) await getAuth().updateUser(renamed, { displayName: data.name! }).catch(() => undefined);
  return { employeeId: data.employeeId };
});
