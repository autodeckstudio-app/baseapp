import { onCall, HttpsError } from "firebase-functions/v2/https";
import { shouldEnforceAppCheck } from "../../lib/environment.js";
import { getFirestore } from "firebase-admin/firestore";
import { getAuth } from "firebase-admin/auth";
import { leftAt, type AttendanceRecord, type Employee } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { extractUser, assertRole, assertTenant } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { writeAuditLog } from "../../middleware/audit.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { deactivateStaffMemberSchema } from "../../schemas/employee.js";
import { assertNotOwner } from "../../lib/roleResolver.js";
import { attendanceId, closedDay, studioDate } from "../../lib/staff-days.js";
import { eraseStaffMember } from "../../lib/erase-staff.js";
import { isPinAccount } from "../../lib/staff-pin.js";

// Admin-only. Soft-deletes a staff member: demotes their account to customer,
// revokes any live sessions, and marks the Employee record terminated.
// Not a hard delete: finished cars and the record of changes must still say who. `forGood` then deletes the rest
// for someone who already left (lib/erase-staff.ts).
// Their open day ends now, the cars they have go back to the floor, and their
// PIN is deleted, so nothing of theirs stays running (restoreStaffMember undoes it).
export const deactivateStaffMember = onCall({ region: "asia-south1", enforceAppCheck: shouldEnforceAppCheck() }, async (request) => {
  const user = extractUser(request);
  assertRole(user, "admin");

  const data = validate(deactivateStaffMemberSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "employee.deactivate");

  const db = getFirestore();
  const ref = db.collection(COLLECTIONS.employees()).doc(data.employeeId);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError("not-found", "Employee not found.");

  const existing = snap.data() as Employee;
  assertTenant(user, existing.tenantId);

  if (data.forGood) {
    assertNotOwner(user, existing);
    await eraseStaffMember(db, user, existing);
    return { employeeId: data.employeeId, erased: true };
  }

  if (existing.terminatedAt) {
    return { employeeId: data.employeeId, alreadyTerminated: true };
  }

  assertNotOwner(user, existing);

  // Demote, don't disable. Staff sign in with their own Google account,
  // which may also be how they book as a customer. Deactivation drops the
  // account to customer claims and kills live sessions, so staff access
  // ends immediately (the admin session cookie is verified with
  // checkRevoked) while the person keeps their customer history. The role
  // resolver also re-checks the roster at every sign-in, so an inactive
  // entry can never grant staff claims again.
  const adminAuth = getAuth();
  if (existing.authUid) {
    await adminAuth.setCustomUserClaims(existing.authUid, {
      role: "customer",
      tenantId: existing.tenantId,
      studioId: null,
    });
    await adminAuth.revokeRefreshTokens(existing.authUid);
    // A sign-in made only for the PIN has no other use, so it is switched off.
    if (isPinAccount(existing)) await adminAuth.updateUser(existing.authUid, { disabled: true });
  }

  const now = new Date().toISOString();

  await db.runTransaction(async (tx) => {
    const dayRef = db.collection(COLLECTIONS.attendance()).doc(attendanceId(existing, studioDate(new Date(now))));
    const day = (await tx.get(dayRef)).data() as AttendanceRecord | undefined;
    const cars = (await tx.get(db.collection(COLLECTIONS.jobs()).where("assignedEmployeeId", "==", existing.id))).docs
      .filter((d) => !["DELIVERED", "CANCELLED"].includes(d.data()["status"] as string));
    tx.update(ref, { active: false, terminatedAt: now, pinSet: false, updatedAt: now });
    tx.delete(db.collection(COLLECTIONS.staffPins()).doc(existing.id));
    if (day?.checkInAt && !day.checkOutAt) tx.update(dayRef, { ...closedDay(day, Date.parse(leftAt(day, Date.parse(now)) ?? now)), markedBy: user.uid, updatedAt: now });
    for (const d of cars) tx.update(d.ref, { assignedEmployeeId: null, leadName: null });
    writeAuditLog(tx, {
      action: "employee.deactivated",
      entityType: "Employee",
      entityId: data.employeeId,
      user,
      studioId: existing.studioId,
      before: { active: true },
      after: { active: false, terminatedAt: now, name: existing.name ?? "", carsFreed: cars.map((d) => d.id) },
    });
  });

  return { employeeId: data.employeeId, alreadyTerminated: false };
});
