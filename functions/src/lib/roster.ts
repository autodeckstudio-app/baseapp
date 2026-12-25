import { HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import { writesPrices, type Employee } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import type { AuthorizedUser } from "@autodeck/auth";

/**
 * Loads the caller's ACTIVE staff roster record, matched by auth uid.
 * Attendance and other staff-self-service callables resolve identity this
 * way — the client never supplies an employeeId for self-service actions.
 */
export async function rosterRecordFor(user: AuthorizedUser): Promise<Employee> {
  const db = getFirestore();
  const snap = await db
    .collection(COLLECTIONS.employees())
    .where("authUid", "==", user.uid)
    .where("tenantId", "==", user.claims.tenantId)
    .where("active", "==", true)
    .limit(1)
    .get();
  if (snap.empty) {
    throw new HttpsError("permission-denied", "No active staff roster record for this account.");
  }
  const doc = snap.docs[0];
  if (!doc) {
    throw new HttpsError("permission-denied", "No active staff roster record for this account.");
  }
  return doc.data() as Employee;
}

/** Loads any employee roster record by id, tenant-checked against the caller. */
export async function rosterRecordById(user: AuthorizedUser, employeeId: string): Promise<Employee> {
  const db = getFirestore();
  const snap = await db.collection(COLLECTIONS.employees()).doc(employeeId).get();
  if (!snap.exists) {
    throw new HttpsError("not-found", "Employee not found.");
  }
  const employee = snap.data() as Employee;
  if (employee.tenantId !== user.claims.tenantId) {
    throw new HttpsError("permission-denied", "Access denied to this employee.");
  }
  return employee;
}

/** The caller's own roster record, or null for the owner and for accounts without one. */
export async function ownRoster(user: AuthorizedUser): Promise<Employee | null> {
  if (user.claims.role !== "studio") return null;
  const snap = await getFirestore().collection(COLLECTIONS.employees()).where("tenantId", "==", user.claims.tenantId).where("authUid", "==", user.uid).where("active", "==", true).limit(1).get();
  return (snap.docs[0]?.data() as Employee | undefined) ?? null;
}

/** Washers and garage helpers never set a price. */
export async function assertWritesPrices(user: AuthorizedUser): Promise<void> {
  const me = await ownRoster(user);
  if (me && !writesPrices(me)) throw new HttpsError("permission-denied", me.work === "garage_helper" ? "The garage manager writes the price." : "A detailer or the office writes the price.");
}
