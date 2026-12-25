// Salaries: worked out from the days on record, paid once per person per month, and written as one spending line so the
// month's report agrees. Everything is read and added up here; an app only shows the result.
import { HttpsError } from "firebase-functions/v2/https";
import type { DocumentSnapshot, Firestore, Transaction } from "firebase-admin/firestore";
import { carsFinished, monthPay, spentAs, type ServiceJob, type Employee, type Expense, type SalaryPayment, type StaffMonth, type StudioConfig } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { readMonth, studioDate } from "./staff-days.js";

export const salaryId = (tenantId: string, employeeId: string, month: string): string => `${tenantId}__${employeeId}__${month}`;
export const salaryRef = (db: Firestore, tenantId: string, employeeId: string, month: string) => db.collection(COLLECTIONS.salaries()).doc(salaryId(tenantId, employeeId, month));

/** A car is booked, worked on and finished well inside this. */
const BEFORE_DAYS = 60;
/** Cars finished in a month, for the whole team in one read. */
export async function carsByPerson(db: Firestore, tenantId: string, month: string): Promise<Map<string, number>> {
  const start = Date.parse(`${month}-01T00:00:00+05:30`);
  const jobs = await db.collection(COLLECTIONS.jobs()).where("tenantId", "==", tenantId)
    .where("createdAt", ">=", new Date(start - BEFORE_DAYS * 86_400_000).toISOString()).where("createdAt", "<", new Date(start + 32 * 86_400_000).toISOString())
    .orderBy("createdAt", "desc").select("assignedEmployeeId", "leadName", "status", "statusHistory").get();
  return carsFinished(jobs.docs.map((d) => d.data() as ServiceJob), month);
}

/** One person's month: their days, what they earned, what they already had, and whether it is paid. */
export async function staffMonth(db: Firestore, e: Employee, month: string, cars = 0, now: Date = new Date()): Promise<StaffMonth> {
  const today = studioDate(now);
  const [records, config, advances, paid] = await Promise.all([
    readMonth(db, e, month, today),
    e.studioId ? db.collection(COLLECTIONS.studioConfig()).doc(e.studioId).get() : null,
    db.collection(COLLECTIONS.expenses()).where("employeeId", "==", e.id).where("month", "==", month).get(),
    salaryRef(db, e.tenantId, e.id, month).get(),
  ]);
  return {
    employeeId: e.id, name: e.name, active: e.active, terms: e.pay ?? null,
    pay: monthPay({ month, today, terms: e.pay ?? null, holidays: (config?.data() as StudioConfig | undefined)?.holidays ?? [], records, leftOn: e.terminatedAt ? studioDate(new Date(e.terminatedAt)) : null }),
    advancePaise: advances.docs.map((d) => d.data() as Expense).filter((x) => x.tenantId === e.tenantId && spentAs(x) === "SALARY_ADVANCE").reduce((n, x) => n + x.amount, 0),
    cars,
    paid: (paid.data() as SalaryPayment | undefined) ?? null,
  };
}

/** A paid month stands still: its days, extra time and advances change only after the salary is undone. */
export async function assertMonthOpen(tx: Transaction, db: Firestore, e: Pick<Employee, "tenantId" | "id">, month: string): Promise<void> {
  if ((await tx.get(salaryRef(db, e.tenantId, e.id, month))).exists) throw new HttpsError("failed-precondition", "That month's salary is already paid.");
}

/** Salary lines are changed only where the salary is, and an advance already taken off a paid salary stays as it is. */
export async function assertSpendOpen(tx: Transaction, db: Firestore, x: Pick<Expense, "tenantId" | "category" | "month" | "employeeId" | "salaryMonth">): Promise<void> {
  if (spentAs(x) === "SALARY") throw new HttpsError("failed-precondition", "This is a paid salary. Undo it on the person's page in Team.");
  if (x.category !== "SALARY_ADVANCE" || !x.employeeId) return;
  const paid: DocumentSnapshot = await tx.get(salaryRef(db, x.tenantId, x.employeeId, x.month));
  if (paid.exists) throw new HttpsError("failed-precondition", "That month's salary is already paid. Undo it on the person's page in Team first.");
}
