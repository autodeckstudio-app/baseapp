import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore } from "firebase-admin/firestore";
import { monthDates, payDue, type Employee, type Expense, type SalaryPayment } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { shouldEnforceAppCheck } from "../../lib/environment.js";
import { extractUser, assertRole } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { enforceRateLimit, subjectFrom } from "../../middleware/rateLimit.js";
import { writeAuditLog } from "../../middleware/audit.js";
import { paySalarySchema } from "../../schemas/employee.js";
import { salaryRef, staffMonth } from "../../lib/salary.js";
import { studioDate } from "../../lib/staff-days.js";

/** Admin only: records that a month's salary was handed over. Money given earlier is an advance, not a salary. */
export const paySalary = onCall({ region: "asia-south1", enforceAppCheck: shouldEnforceAppCheck() }, async (request) => {
  const user = extractUser(request);
  assertRole(user, "admin");
  const data = validate(paySalarySchema, request.data);
  await enforceRateLimit(subjectFrom(user), "staff.pay");
  const db = getFirestore(), today = studioDate();
  const e = (await db.collection(COLLECTIONS.employees()).doc(data.employeeId).get()).data() as Employee | undefined;
  if (!e || e.tenantId !== user.claims.tenantId || !e.studioId) throw new HttpsError("not-found", "Staff member not found.");
  if (!e.pay) throw new HttpsError("failed-precondition", "Set the monthly salary first.");
  if (data.paidOn > today) throw new HttpsError("invalid-argument", "The date is in the future.");
  if (e.active && today < monthDates(data.month).at(-1)!) throw new HttpsError("failed-precondition", "The month is not over. Money given now is an advance.");
  const m = await staffMonth(db, e, data.month);
  const { duePaise } = payDue({ earnedPaise: m.pay.earnedPaise, overtimePaise: m.pay.overtimePaise, advancePaise: m.advancePaise, extraPaise: data.extraPaise });
  if (duePaise !== data.duePaise) throw new HttpsError("aborted", "The days or advances changed. Look at the amount again.");
  const now = new Date().toISOString(), ref = salaryRef(db, e.tenantId, e.id, data.month), spendRef = db.collection(COLLECTIONS.expenses()).doc();
  const salary: SalaryPayment = {
    id: ref.id, tenantId: e.tenantId, studioId: e.studioId, employeeId: e.id, employeeName: e.name, month: data.month,
    monthlyPaise: e.pay.monthlyPaise, workingDays: m.pay.workingDays, halves: m.pay.halves, earnedPaise: m.pay.earnedPaise,
    overtimeMinutes: m.pay.overtimeMinutes, overtimePaise: m.pay.overtimePaise,
    advancePaise: m.advancePaise, extraPaise: data.extraPaise, extraNote: data.extraPaise ? data.extraNote ?? null : null, paidPaise: duePaise,
    paidVia: data.paidVia, paidOn: data.paidOn, expenseId: spendRef.id, createdBy: user.uid, createdAt: now,
  };
  const spend: Expense = {
    id: spendRef.id, tenantId: e.tenantId, studioId: e.studioId, amount: duePaise, category: "SALARY_ADVANCE", salaryMonth: data.month, paidVia: data.paidVia, vendor: e.name,
    date: data.paidOn, month: data.paidOn.slice(0, 7), notes: `Salary for ${data.month}`, employeeId: e.id, createdBy: user.uid, createdAt: now, updatedAt: now,
  };
  await db.runTransaction(async (tx) => {
    if ((await tx.get(ref)).exists) throw new HttpsError("already-exists", "This month is already paid.");
    tx.create(ref, salary);
    tx.create(spendRef, spend);
    writeAuditLog(tx, { action: "salary.paid", entityType: "Employee", entityId: e.id, user, studioId: e.studioId, after: { name: e.name, month: data.month, paidPaise: duePaise, extraPaise: data.extraPaise, extraNote: salary.extraNote }, metadata: { toUid: e.authUid } });
  });
  return { salary };
});
