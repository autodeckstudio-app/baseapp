import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import { getAuth } from "firebase-admin/auth";
import type { Employee } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { shouldEnforceAppCheck } from "../../lib/environment.js";
import { extractUser, assertRole } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { writeAuditLog } from "../../middleware/audit.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { setStaffPinSchema } from "../../schemas/employee.js";
import { hashPin, isWeakPin, type PinRecord } from "../../lib/staff-pin.js";

// Admin only. Sets or resets a staff member's sign-in mobile number and PIN.
// The PIN is stored hashed in staffPins/{employeeId} (server-only) and is
// never returned, logged or audit-recorded. Resetting clears any lock and
// signs the person out everywhere, so a lost phone loses access.
export const setStaffPin = onCall({ region: "asia-south1", enforceAppCheck: shouldEnforceAppCheck() }, async (request) => {
  const user = extractUser(request);
  assertRole(user, "admin");
  const data = validate(setStaffPinSchema, request.data);
  await enforceRateLimit(subjectFrom(user), "employee.setPin");
  if (isWeakPin(data.pin)) {
    throw new HttpsError("invalid-argument", "Pick a PIN that is harder to guess (not 1111 or 1234).");
  }

  const db = getFirestore();
  const ref = db.collection(COLLECTIONS.employees()).doc(data.employeeId);
  const snap = await ref.get();
  const emp = snap.data() as Employee | undefined;
  if (!emp || emp.tenantId !== user.claims.tenantId) throw new HttpsError("not-found", "Staff member not found.");
  if (!emp.active || emp.role !== "studio") throw new HttpsError("failed-precondition", "Only active staff can have a PIN.");

  const clash = await db
    .collection(COLLECTIONS.employees())
    .where("phoneKey", "==", data.phone)
    .where("active", "==", true)
    .limit(2)
    .get();
  const other = clash.docs.find((d) => d.id !== emp.id);
  if (other) {
    throw new HttpsError("already-exists", `This mobile number is already used by ${(other.data() as Employee).name}.`);
  }

  const hash = await hashPin(data.pin);
  const now = new Date().toISOString();
  const record: PinRecord = { employeeId: emp.id, tenantId: emp.tenantId, hash, failed: 0, lockedUntil: null, updatedAt: now };
  const reset = emp.pinSet === true;
  await db.runTransaction(async (tx) => {
    tx.set(db.collection(COLLECTIONS.staffPins()).doc(emp.id), record);
    tx.update(ref, { phone: data.phone, phoneKey: data.phone, pinSet: true, updatedAt: now });
    writeAuditLog(tx, {
      action: "employee.pin_set",
      entityType: "Employee",
      entityId: emp.id,
      user,
      studioId: emp.studioId,
      before: { name: emp.name, pinSet: reset },
      after: { name: emp.name, pinSet: true, mobileEnding: data.phone.slice(-4) },
    });
  });
  if (reset && emp.authUid) await getAuth().revokeRefreshTokens(emp.authUid).catch(() => undefined);
  return { ok: true as const };
});
