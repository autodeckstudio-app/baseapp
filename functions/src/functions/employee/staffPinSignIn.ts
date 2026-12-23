import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import { getAuth } from "firebase-admin/auth";
import type { Employee } from "@autodeck/core";
import type { AuthorizedUser } from "@autodeck/auth";
import { COLLECTIONS } from "@autodeck/database";
import { shouldEnforceAppCheck } from "../../lib/environment.js";
import { validate } from "../../middleware/validate.js";
import { writeAuditLog } from "../../middleware/audit.js";
import { enforcePublicRateLimit, enforceRateLimit } from "../../middleware/rateLimit.js";
import { staffPinSignInSchema } from "../../schemas/employee.js";
import { afterWrongPin, hashPin, isLocked, pinMatches, type PinRecord } from "../../lib/staff-pin.js";

const WRONG = "Wrong mobile number or PIN.";
const LOCKED = "Too many wrong PINs. Try again in 15 minutes, or ask the office to reset your PIN.";
let decoy: Promise<string> | null = null;

// Staff sign in to the studio app with their mobile number and 4-digit PIN.
// No account is needed beforehand: on the first correct PIN the staff member's
// Firebase account is created (uid staff_<employeeId>) or, if they used Google
// before, their existing account is kept so their history stays theirs.
// Returns a Firebase custom token; the app signs in with it.
//
// 5 wrong PINs lock the PIN for 15 minutes. Every wrong PIN, lock and
// sign-in is audit-logged. An unknown number gets the same answer and the
// same hashing time as a wrong PIN, so numbers cannot be probed.
export const staffPinSignIn = onCall({ region: "asia-south1", enforceAppCheck: shouldEnforceAppCheck() }, async (request) => {
  const data = validate(staffPinSignInSchema, request.data);
  await enforcePublicRateLimit(request.rawRequest, "auth.pinSignIn");
  await enforceRateLimit({ uid: `phone_${data.phone}`, tenantId: null, role: null }, "auth.pinSignIn");

  const db = getFirestore();
  const found = await db
    .collection(COLLECTIONS.employees())
    .where("phoneKey", "==", data.phone)
    .where("active", "==", true)
    .limit(2)
    .get();
  const empDoc = found.size === 1 ? found.docs[0] : undefined;
  const emp = empDoc?.data() as Employee | undefined;
  const pinRef = emp ? db.collection(COLLECTIONS.staffPins()).doc(emp.id) : null;
  const rec = pinRef ? ((await pinRef.get()).data() as PinRecord | undefined) : undefined;
  if (!emp || !empDoc || !pinRef || !rec || emp.role !== "studio" || rec.tenantId !== emp.tenantId) {
    decoy ??= hashPin("0000");
    await pinMatches(data.pin, await decoy);
    throw new HttpsError("permission-denied", WRONG);
  }

  const now = Date.now();
  const uid = emp.authUid || `staff_${emp.id}`;
  const actor: AuthorizedUser = {
    uid,
    displayName: emp.name,
    phone: null,
    email: null,
    claims: { role: "studio", tenantId: emp.tenantId, studioId: emp.studioId },
  };
  const stamp = new Date(now).toISOString();

  // The try is counted before the PIN is checked, so many tries sent at once cannot all be
  // checked against the same count. A correct PIN clears the count below.
  const tried = await db.runTransaction(async (tx) => {
    const cur = (await tx.get(pinRef)).data() as PinRecord | undefined;
    if (!cur || isLocked(cur, now)) return null;
    const next = afterWrongPin(cur, now);
    tx.update(pinRef, { ...next, updatedAt: stamp });
    return { hash: cur.hash, lockedUntil: next.lockedUntil };
  });
  if (!tried) throw new HttpsError("resource-exhausted", LOCKED);
  if (!(await pinMatches(data.pin, tried.hash))) {
    await db.runTransaction(async (tx) => {
      writeAuditLog(tx, {
        action: tried.lockedUntil ? "employee.pin_locked" : "employee.pin_failed",
        entityType: "Employee",
        entityId: emp.id,
        user: actor,
        studioId: emp.studioId,
        after: { name: emp.name, lockedUntil: tried.lockedUntil },
      });
    });
    throw new HttpsError(tried.lockedUntil ? "resource-exhausted" : "permission-denied", tried.lockedUntil ? LOCKED : WRONG);
  }

  const auth = getAuth();
  if (!emp.authUid) {
    await auth.createUser({ uid, displayName: emp.name }).catch((e: { code?: string }) => {
      if (e.code !== "auth/uid-already-exists") throw e;
    });
  }
  await auth.setCustomUserClaims(uid, { ...actor.claims });
  await db.runTransaction(async (tx) => {
    tx.update(pinRef, { failed: 0, lockedUntil: null, updatedAt: stamp });
    if (!emp.authUid) tx.update(empDoc.ref, { authUid: uid, updatedAt: stamp });
    writeAuditLog(tx, {
      action: "employee.pin_signed_in",
      entityType: "Employee",
      entityId: emp.id,
      user: actor,
      studioId: emp.studioId,
      after: { name: emp.name },
    });
  });
  return { token: await auth.createCustomToken(uid) };
});
