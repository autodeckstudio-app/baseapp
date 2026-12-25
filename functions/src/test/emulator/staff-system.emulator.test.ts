/**
 * TEST. The staff loop on real emulators: a car has one person, a forgotten day is closed, the office corrects it,
 * a month's salary is paid once, and a removed person leaves nothing running and can come back.
 */
import { describe, expect, it } from "vitest";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import type { AttendanceRecord, Employee, Expense, ServiceJob, StaffMonth } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { markAttendance } from "../../functions/attendance/markAttendance.js";
import { createExpense } from "../../functions/expense/createExpense.js";
import { deleteExpense } from "../../functions/expense/deleteExpense.js";
import { listExpenses } from "../../functions/expense/listExpenses.js";
import { deactivateStaffMember } from "../../functions/employee/deactivateStaffMember.js";
import { getFloorPeople } from "../../functions/employee/getFloorPeople.js";
import { getStaffPay } from "../../functions/employee/getStaffPay.js";
import { paySalary } from "../../functions/employee/paySalary.js";
import { restoreStaffMember } from "../../functions/employee/restoreStaffMember.js";
import { undoSalary } from "../../functions/employee/undoSalary.js";
import { updateStaffDetails } from "../../functions/employee/updateStaffDetails.js";
import { assignJob } from "../../functions/job/assignJob.js";
import { attendanceId, closeForgottenDays, studioDate } from "../../lib/staff-days.js";

const db = getFirestore();
let n = 0;
type Fn = { run: (r: never) => unknown };
async function floor() {
  const id = `${Date.now()}-${++n}`, T = `sys-t-${id}`, S = `sys-s-${id}`;
  const admin = { uid: `owner-${id}`, token: { role: "admin", tenantId: T, studioId: null } };
  await db.collection(COLLECTIONS.studioConfig()).doc(S).set({ id: S, tenantId: T, holidays: [], operatingHours: Array.from({ length: 7 }, (_, dayOfWeek) => ({ dayOfWeek, open: "10:00", close: "19:00", closed: false })) });
  const person = async (name: string, over: Partial<Employee> = {}) => {
    const eid = `${name.toLowerCase()}-${id}`;
    const e = { id: eid, tenantId: T, studioId: S, authUid: `staff_${eid}`, name, phone: `9${String(Date.now() + ++n).slice(-9)}`, role: "studio", active: true, createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "", terminatedAt: null, ...over } as Employee;
    await db.collection(COLLECTIONS.employees()).doc(eid).set(e);
    return { e, auth: { uid: e.authUid, token: { role: "studio", tenantId: T, studioId: S } } };
  };
  const job = async (over: Partial<ServiceJob> = {}) => {
    const ref = db.collection(COLLECTIONS.jobs()).doc(`job-${id}-${++n}`);
    await ref.set({ id: ref.id, tenantId: T, studioId: S, status: "IN_PROGRESS", assignedEmployeeId: null, ...over });
    return ref;
  };
  const day = async (e: Employee, date: string, over: Partial<AttendanceRecord> = {}) => {
    const ref = db.collection(COLLECTIONS.attendance()).doc(attendanceId(e, date));
    await ref.set({ id: ref.id, tenantId: T, studioId: S, employeeId: e.id, employeeAuthUid: e.authUid, date, status: "PRESENT", checkInAt: `${date}T04:30:00.000Z`, checkOutAt: null, breaks: [], workedMinutes: 0, notes: null, markedBy: "x", createdAt: "", updatedAt: "", ...over });
    return ref;
  };
  return { T, S, admin, person, job, day };
}
const call = <R = unknown>(fn: unknown, auth: unknown, data: unknown = {}) => (fn as Fn).run({ data, auth, rawRequest: { ip: "1" } } as never) as Promise<R>;
const ago = (days: number) => studioDate(new Date(Date.now() - days * 86_400_000));

describe("a car has one person", () => {
  it("is taken, handed over with the right name, and refused when someone else took it first", async () => {
    const f = await floor(), a = await f.person("Asha"), b = await f.person("Bir"), ref = await f.job();
    await call(assignJob, a.auth, { jobId: ref.id, employeeId: a.e.id, expected: null });
    expect((await ref.get()).data()).toMatchObject({ assignedEmployeeId: a.e.id, leadName: "Asha" });
    await expect(call(assignJob, b.auth, { jobId: ref.id, employeeId: b.e.id, expected: null })).rejects.toThrow("Asha has this car now.");
    await call(assignJob, a.auth, { jobId: ref.id, employeeId: b.e.id, expected: a.e.id });
    expect((await ref.get()).data()).toMatchObject({ assignedEmployeeId: b.e.id, leadName: "Bir" });
    const logs = await db.collection(COLLECTIONS.auditLog()).where("entityId", "==", ref.id).get();
    expect(logs.docs.filter((d) => d.data()["action"] === "job.assigned")).toHaveLength(2);
  });
  it("stays inside the studio and off finished visits", async () => {
    const f = await floor(), g = await floor(), a = await f.person("Asha"), z = await g.person("Zed"), ref = await f.job(), done = await f.job({ status: "DELIVERED" });
    await expect(call(assignJob, z.auth, { jobId: ref.id, employeeId: z.e.id, expected: null })).rejects.toThrow();
    await expect(call(assignJob, a.auth, { jobId: ref.id, employeeId: z.e.id, expected: null })).rejects.toThrow("not on the team");
    await expect(call(assignJob, a.auth, { jobId: done.id, employeeId: a.e.id, expected: null })).rejects.toThrow("over");
  });
  it("shows names to the floor, never mobiles, pay or people who left", async () => {
    const f = await floor(), a = await f.person("Asha", { pay: { monthlyPaise: 1, dayOff: 0, from: "2026-01-01" } });
    await f.person("Bir"); await f.person("Gone", { active: false }); await f.day(a.e, studioDate());
    const { people } = await call<{ people: Record<string, unknown>[] }>(getFloorPeople, a.auth);
    expect(people).toEqual([{ id: a.e.id, name: "Asha", team: "both", me: true, here: true }, expect.objectContaining({ name: "Bir", me: false, here: false })]);
  });
});

describe("days", () => {
  it("closes a forgotten day at closing time, once, and leaves today alone", async () => {
    const f = await floor(), a = await f.person("Asha"), y = ago(1);
    const old = await f.day(a.e, y, { breaks: [{ startedAt: `${y}T08:00:00.000Z`, endedAt: null }] }), today = await f.day(a.e, studioDate());
    await closeForgottenDays(db);
    // 10:00 to 19:00 is 9 hours; the break nobody ended counts as one.
    expect((await old.get()).data()).toMatchObject({ autoClosed: true, checkOutAt: `${y}T13:30:00.000Z`, workedMinutes: 480 });
    expect((await today.get()).data()!["checkOutAt"]).toBeNull();
    const first = (await old.get()).updateTime!;
    await closeForgottenDays(db);
    expect((await old.get()).updateTime!.isEqual(first)).toBe(true);
  });
  it("the office puts the times right and hours follow", async () => {
    const f = await floor(), a = await f.person("Asha"), y = ago(2);
    const ref = await f.day(a.e, y, { autoClosed: true, checkOutAt: `${y}T13:30:00.000Z`, breaks: [{ startedAt: `${y}T08:00:00.000Z`, endedAt: `${y}T08:30:00.000Z` }] });
    await call(markAttendance, f.admin, { employeeId: a.e.id, date: y, status: "PRESENT", times: { in: "09:30", out: "17:00" }, notes: "Left early" });
    expect((await ref.get()).data()).toMatchObject({ autoClosed: false, checkInAt: `${y}T04:00:00.000Z`, checkOutAt: `${y}T11:30:00.000Z`, workedMinutes: 420, notes: "Left early" });
    await expect(call(markAttendance, f.admin, { employeeId: a.e.id, date: y, status: "PRESENT", times: { in: "17:00", out: "09:30" } })).rejects.toThrow("leave before");
    await expect(call(markAttendance, f.admin, { employeeId: a.e.id, date: y, status: "PRESENT", times: { in: "09:30", out: null } })).rejects.toThrow("time they left");
    await expect(call(markAttendance, a.auth, { employeeId: a.e.id, date: y, status: "PRESENT" })).rejects.toThrow();
  });
});

describe("salary", () => {
  it("is worked out from days, less advances, paid once, in the spending, and can be undone", async () => {
    const f = await floor(), a = await f.person("Asha"), month = studioDate(new Date(Date.parse(`${studioDate().slice(0, 7)}-01T00:00:00Z`) - 5 * 86_400_000)).slice(0, 7);
    await call(updateStaffDetails, f.admin, { employeeId: a.e.id, pay: { monthlyPaise: 3_000_000, dayOff: null, from: "2026-01-01" } });
    for (const d of ["01", "02", "03"]) await f.day(a.e, `${month}-${d}`, { checkOutAt: `${month}-${d}T13:30:00.000Z`, workedMinutes: 540 });
    await call(createExpense, f.admin, { studioId: f.S, amount: 50_000, category: "SALARY_ADVANCE", paidVia: "CASH", date: `${month}-04`, employeeId: a.e.id });
    await expect(call(getStaffPay, a.auth, { month })).rejects.toThrow();
    const { people } = await call<{ people: StaffMonth[] }>(getStaffPay, f.admin, { month });
    const p = people[0]!, days = p.pay.workingDays, earned = Math.round(3_000_000 * 3 / days / 100) * 100;
    expect(p).toMatchObject({ advancePaise: 50_000, paid: null, pay: { halves: 6, earnedPaise: earned } });
    const pay = { employeeId: a.e.id, month, extraPaise: 10_000, extraNote: "Festival", paidVia: "UPI", paidOn: studioDate(), duePaise: earned - 50_000 + 10_000 };
    await expect(call(paySalary, f.admin, { ...pay, duePaise: 1 })).rejects.toThrow("changed");
    await call(paySalary, f.admin, pay);
    await expect(call(paySalary, f.admin, pay)).rejects.toThrow();
    const lines = (await db.collection(COLLECTIONS.expenses()).where("employeeId", "==", a.e.id).get()).docs.map((d) => d.data() as Expense);
    const line = lines.find((x) => x.salaryMonth)!, advance = lines.find((x) => !x.salaryMonth)!;
    expect(line).toMatchObject({ amount: pay.duePaise, paidVia: "UPI" });
    // The rules and the list both keep this kind from the team, so nobody reads a colleague's pay.
    expect(line.category).toBe("SALARY_ADVANCE");
    expect((await call<{ expenses: Expense[] }>(listExpenses, a.auth, { studioId: f.S })).expenses).toEqual([]);
    expect((await call<{ expenses: Expense[] }>(listExpenses, f.admin, { studioId: f.S })).expenses.length).toBeGreaterThan(0);
    await expect(call(deleteExpense, f.admin, { expenseId: line.id })).rejects.toThrow("paid salary");
    await expect(call(deleteExpense, f.admin, { expenseId: advance.id })).rejects.toThrow("already paid");
    await call(undoSalary, f.admin, { employeeId: a.e.id, month });
    expect((await db.collection(COLLECTIONS.expenses()).doc(line.id).get()).exists).toBe(false);
    expect((await call<{ people: StaffMonth[] }>(getStaffPay, f.admin, { month })).people[0]!.paid).toBeNull();
  });
  it("is not paid before the month is over", async () => {
    const f = await floor(), a = await f.person("Asha", { pay: { monthlyPaise: 100, dayOff: null, from: "2026-01-01" } }), next = `${Number(studioDate().slice(0, 4)) + 1}-12`;
    await expect(call(paySalary, f.admin, { employeeId: a.e.id, month: next, extraPaise: 0, paidVia: "CASH", paidOn: studioDate(), duePaise: 100 })).rejects.toThrow("not over");
  });
});

describe("leaving and coming back", () => {
  it("ends the day, frees the cars, removes the PIN and the sign-in, and brings back on request", async () => {
    const f = await floor(), a = await f.person("Asha"), ref = await f.job(), done = await f.job({ status: "DELIVERED", assignedEmployeeId: a.e.id, leadName: "Asha" });
    await getAuth().createUser({ uid: a.e.authUid });
    await db.collection(COLLECTIONS.staffPins()).doc(a.e.id).set({ hash: "x" });
    await call(assignJob, a.auth, { jobId: ref.id, employeeId: a.e.id, expected: null });
    const today = await f.day(a.e, studioDate(), { checkInAt: new Date(Date.now() - 3_600_000).toISOString() });
    await call(deactivateStaffMember, f.admin, { employeeId: a.e.id });
    expect((await today.get()).data()).toMatchObject({ workedMinutes: 60 });
    expect((await ref.get()).data()).toMatchObject({ assignedEmployeeId: null, leadName: null });
    expect((await done.get()).data()).toMatchObject({ leadName: "Asha" });
    expect((await db.collection(COLLECTIONS.staffPins()).doc(a.e.id).get()).exists).toBe(false);
    expect((await getAuth().getUser(a.e.authUid)).disabled).toBe(true);
    await call(restoreStaffMember, f.admin, { employeeId: a.e.id });
    expect((await db.collection(COLLECTIONS.employees()).doc(a.e.id).get()).data()).toMatchObject({ active: true, terminatedAt: null, pinSet: false });
    expect((await getAuth().getUser(a.e.authUid)).disabled).toBe(false);
  });
  it("a new name shows on the cars they have now, not on finished work", async () => {
    const f = await floor(), a = await f.person("Ahsa"), open = await f.job({ assignedEmployeeId: a.e.id, leadName: "Ahsa" }), done = await f.job({ status: "DELIVERED", assignedEmployeeId: a.e.id, leadName: "Ahsa" });
    await call(updateStaffDetails, f.admin, { employeeId: a.e.id, name: "Asha" });
    expect((await open.get()).data()!["leadName"]).toBe("Asha");
    expect((await done.get()).data()!["leadName"]).toBe("Ahsa");
  });
  it("never removes or changes the owner's own account", async () => {
    const f = await floor(), me = await f.person("Owner", { authUid: f.admin.uid });
    await expect(call(deactivateStaffMember, f.admin, { employeeId: me.e.id })).rejects.toThrow("owner's own account");
  });
});
