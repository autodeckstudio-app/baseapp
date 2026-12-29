// Delete a team member for good. Only for someone who already left, and it cannot be undone.
// Goes: their mobile, email, PIN, sign-in, salary terms, days off, documents and the days on record.
// Stays: their name, so finished cars and the record of changes still say who did the work; and what they were paid,
// with the days of those months, because that is the studio's money record.
import { getAuth } from "firebase-admin/auth";
import type { Firestore } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import { HttpsError } from "firebase-functions/v2/https";
import type { AuthorizedUser } from "@autodeck/auth";
import type { AttendanceRecord, Employee, SalaryPayment } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { writeAuditLog } from "../middleware/audit.js";
import { isPinAccount } from "./staff-pin.js";

/** Safe to run again if it stops half way: the name-only record is written last. */
export async function eraseStaffMember(db: Firestore, user: AuthorizedUser, e: Employee): Promise<void> {
  if (e.erasedAt) return;
  if (!e.terminatedAt || e.active) throw new HttpsError("failed-precondition", "Remove them from the team first.");
  const theirs = async (name: string) => (await db.collection(name).where("employeeId", "==", e.id).get()).docs.filter((d) => d.get("tenantId") === e.tenantId);
  const [days, salaries, leave, documents, uploads] = await Promise.all([
    theirs(COLLECTIONS.attendance()), theirs(COLLECTIONS.salaries()), theirs(COLLECTIONS.staffLeave()), theirs(COLLECTIONS.staffDocuments()), theirs(COLLECTIONS.staffDocumentUploads()),
  ]);
  const paid = new Set(salaries.map((d) => (d.data() as SalaryPayment).month));
  if (documents.length || uploads.length) await getStorage().bucket().deleteFiles({ prefix: `${e.tenantId}/staffPrivate/${e.id}/` });
  const gone = days.filter((x) => !paid.has((x.data() as AttendanceRecord).date.slice(0, 7))), writer = db.bulkWriter();
  const deletes = [...[...gone, ...leave, ...documents, ...uploads].map((d) => d.ref), db.collection(COLLECTIONS.staffPins()).doc(e.id)].map((r) => writer.delete(r));
  await writer.close();
  await Promise.all(deletes);
  // A sign-in made only for the PIN has no other use. A Google account may also be a customer's, so it is left alone.
  if (isPinAccount(e)) await getAuth().deleteUser(e.authUid).catch((err: { code?: string }) => { if (err.code !== "auth/user-not-found") throw err; });

  const ref = db.collection(COLLECTIONS.employees()).doc(e.id);
  await db.runTransaction(async (tx) => {
    const now = new Date().toISOString(), was = (await tx.get(ref)).data() as Employee;
    if (was.erasedAt) return;
    if (was.active) throw new HttpsError("aborted", "They were brought back just now. Refresh and check.");
    const left: Employee = { id: was.id, tenantId: was.tenantId, studioId: was.studioId, authUid: was.authUid, name: was.name, phone: "", role: was.role, active: false, createdAt: was.createdAt, updatedAt: now, terminatedAt: was.terminatedAt, erasedAt: now };
    tx.set(ref, left);
    writeAuditLog(tx, { action: "employee.erased", entityType: "Employee", entityId: was.id, user, studioId: was.studioId, before: { active: false }, after: { name: was.name, daysDeleted: gone.length, salariesKept: salaries.length } });
  });
}
