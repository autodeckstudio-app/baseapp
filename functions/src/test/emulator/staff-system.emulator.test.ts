/**
 * TEST. The staff loop on real emulators: a car has one person, a forgotten day is closed, the office corrects it,
 * a month's salary is paid once, and a removed person leaves nothing running and can come back.
 */
import { describe, expect, it } from "vitest";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import type { AttendanceRecord, Employee, Expense, MyMonth, ServiceJob, StaffAsk, StaffMonth } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { askOvertime } from "../../functions/attendance/askOvertime.js";
import { checkInAttendance } from "../../functions/attendance/checkInAttendance.js";
import { checkOutAttendance } from "../../functions/attendance/checkOutAttendance.js";
import { startAttendanceBreak } from "../../functions/attendance/startAttendanceBreak.js";
import { decideOvertime } from "../../functions/attendance/decideOvertime.js";
import { askLeave } from "../../functions/employee/askLeave.js";
import { decideLeave } from "../../functions/employee/decideLeave.js";
import { getMyMonth } from "../../functions/employee/getMyMonth.js";
import { setJobPrices } from "../../functions/job/setJobPrices.js";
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
import { buildStaffAlerts } from "../../lib/notification-events.js";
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
    expect(people).toEqual([{ id: a.e.id, name: "Asha", team: "both", does: "All work", me: true, here: true }, expect.objectContaining({ name: "Bir", me: false, here: false })]);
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
    expect((await ref.get()).data()).toMatchObject({ autoClosed: false, checkInAt: `${y}T04:00:00.000Z`, checkOutAt: `${y}T11:30:00.000Z`, workedMinutes: 390, notes: "Left early" });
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

describe("hours stay inside opening time", () => {
  const open = (S: string, from: string, to: string) => db.collection(COLLECTIONS.studioConfig()).doc(S).update({ operatingHours: Array.from({ length: 7 }, (_, dayOfWeek) => ({ dayOfWeek, open: from, close: to, closed: false })) });
  const clock = (minutesFromNow: number) => new Date(Date.now() + minutesFromNow * 60_000 + 330 * 60_000).toISOString().slice(11, 16);
  it("keeps the day's opening hours, and after closing the day is over for everyone", async () => {
    const f = await floor(), a = await f.person("Asha");
    await open(f.S, "00:00", "23:59");
    const { id } = await call<{ id: string }>(checkInAttendance, a.auth), ref = db.collection(COLLECTIONS.attendance()).doc(id);
    const day = (await ref.get()).data()!;
    expect(Date.parse(day["closesAt"]) - Date.parse(day["opensAt"])).toBe((24 * 60 - 1) * 60_000);
    // The studio closed a minute ago and they forgot.
    await ref.update({ checkInAt: new Date(Date.now() - 3 * 3_600_000).toISOString(), opensAt: new Date(Date.now() - 2 * 3_600_000).toISOString(), closesAt: new Date(Date.now() - 60_000).toISOString() });
    await expect(call(checkOutAttendance, a.auth)).rejects.toThrow("ended when the studio closed");
    await expect(call(startAttendanceBreak, a.auth)).rejects.toThrow("ended when the studio closed");
    const { people } = await call<{ people: { here: boolean }[] }>(getFloorPeople, a.auth);
    expect(people[0]!.here).toBe(false);
  });
  it("an early start counts from opening, and nobody starts after closing", async () => {
    const f = await floor(), a = await f.person("Asha"), b = await f.person("Bir"), today = studioDate();
    const ref = await f.day(a.e, today, { checkInAt: new Date(Date.now() - 3 * 3_600_000).toISOString(), opensAt: new Date(Date.now() - 3_600_000).toISOString(), closesAt: new Date(Date.now() + 3_600_000).toISOString() });
    await call(checkOutAttendance, a.auth);
    expect((await ref.get()).data()!["workedMinutes"]).toBe(60);
    if (clock(-2) < "00:02") return; // just after midnight there is no earlier closing time today
    await open(f.S, "00:00", clock(-1));
    await expect(call(checkInAttendance, b.auth)).rejects.toThrow("closed for today");
  });
});

describe("extra time, days off and own pay", () => {
  it("is asked for by the person, paid only after a yes, and shown only to them and the office", async () => {
    const f = await floor(), terms = { monthlyPaise: 3_000_000, dayOff: null, from: "2026-01-01" }, a = await f.person("Asha", { pay: terms }), b = await f.person("Bir"), y = ago(1), month = y.slice(0, 7);
    await f.day(a.e, y, { checkOutAt: `${y}T13:30:00.000Z`, workedMinutes: 540, opensAt: `${y}T04:30:00.000Z`, closesAt: `${y}T13:30:00.000Z` });
    await expect(call(askOvertime, b.auth, { date: y, minutes: 60, note: "Late car" })).rejects.toThrow("not checked in");
    await expect(call(askOvertime, a.auth, { date: ago(20), minutes: 60, note: "Late car" })).rejects.toThrow("past week");
    await call(askOvertime, a.auth, { date: y, minutes: 180, note: "Finished the film" });
    const office = () => call<{ asks: StaffAsk[]; people: StaffMonth[] }>(getStaffPay, f.admin, { month });
    expect((await office()).asks).toEqual([{ kind: "overtime", employeeId: a.e.id, name: "Asha", date: y, minutes: 180, note: "Finished the film" }]);
    const mine = () => call<MyMonth>(getMyMonth, a.auth, { month });
    expect((await mine()).mine).toMatchObject({ employeeId: a.e.id, terms, pay: { overtimePaise: 0, halves: 2 } });
    expect((await call<MyMonth>(getMyMonth, b.auth, { month })).mine).toMatchObject({ employeeId: b.e.id, terms: null });
    await expect(call(getMyMonth, b.auth, { month, employeeId: a.e.id })).rejects.toThrow();
    await expect(call(decideOvertime, a.auth, { employeeId: a.e.id, date: y, yes: true })).rejects.toThrow();
    await call(decideOvertime, f.admin, { employeeId: a.e.id, date: y, yes: true, minutes: 90 });
    const m = (await mine()).mine;
    expect(m.pay).toMatchObject({ overtimeMinutes: 90, overtimePaise: Math.round(3_000_000 / m.pay.workingDays * (90 / 540) / 100) * 100 });
    expect((await office()).asks).toEqual([]);
    await expect(call(askOvertime, a.auth, { date: y, minutes: 60, note: "More" })).rejects.toThrow("already said yes");
    // The office can also add it without being asked, but only to a day with times.
    await expect(call(decideOvertime, f.admin, { employeeId: b.e.id, date: y, yes: true, minutes: 60 })).rejects.toThrow("came and left");
    await db.collection(COLLECTIONS.salaries()).doc(`${f.T}__${a.e.id}__${month}`).set({ id: "x" });
    await expect(call(decideOvertime, f.admin, { employeeId: a.e.id, date: y, yes: false })).rejects.toThrow("already paid");
  });
  it("days off fill in the days once the office says yes, and the right people hear about it", async () => {
    const f = await floor(), a = await f.person("Asha"), from = ago(-1), to = ago(-3);
    await expect(call(askLeave, a.auth, { from: ago(1), to })).rejects.toThrow("later day");
    const { ask } = await call<{ ask: { id: string } }>(askLeave, a.auth, { from, to, note: "Family" });
    await call(askLeave, a.auth, { from, to, note: "Family function" });
    const { asks } = await call<{ asks: StaffAsk[] }>(getStaffPay, f.admin, { month: from.slice(0, 7) });
    expect(asks).toEqual([{ kind: "leave", id: ask.id, employeeId: a.e.id, name: "Asha", from, to, note: "Family function" }]);
    await expect(call(decideLeave, a.auth, { id: ask.id, answer: "paid" })).rejects.toThrow();
    await db.collection(COLLECTIONS.studioConfig()).doc(f.S).update({ holidays: [ago(-2)] });
    expect(await call(decideLeave, f.admin, { id: ask.id, answer: "paid" })).toMatchObject({ days: 2 });
    expect((await db.collection(COLLECTIONS.attendance()).doc(attendanceId(a.e, to)).get()).data()).toMatchObject({ status: "ON_LEAVE", notes: "Family function" });
    await expect(call(decideLeave, f.admin, { id: ask.id, answer: "declined" })).rejects.toThrow("already answered");
    expect((await call<MyMonth>(getMyMonth, a.auth, { month: from.slice(0, 7) })).leave).toMatchObject([{ status: "paid" }]);
    const logs = (await db.collection(COLLECTIONS.auditLog()).where("entityId", "==", a.e.id).get()).docs.map((d) => d.data() as never as Parameters<typeof buildStaffAlerts>[1]);
    const told = await buildStaffAlerts(db, logs.find((l) => l.action === "staff.leave_decided")!);
    expect(told).toEqual([expect.objectContaining({ userId: a.e.authUid, title: "Time off: yes, paid" })]);
  });
  it("what someone does sets their team, and helpers and washers cannot set prices or move cars", async () => {
    const f = await floor(), h = await f.person("Hari"), m = await f.person("Manu"), ref = await f.job(), taken = await f.job({ assignedEmployeeId: m.e.id, leadName: "Manu" });
    await call(updateStaffDetails, f.admin, { employeeId: h.e.id, work: "garage_helper" });
    await call(updateStaffDetails, f.admin, { employeeId: m.e.id, work: "garage_manager" });
    expect((await db.collection(COLLECTIONS.employees()).doc(h.e.id).get()).data()).toMatchObject({ work: "garage_helper", team: "garage" });
    await expect(call(assignJob, h.auth, { jobId: taken.id, employeeId: h.e.id, expected: m.e.id })).rejects.toThrow("garage manager");
    await expect(call(assignJob, h.auth, { jobId: ref.id, employeeId: m.e.id, expected: null })).rejects.toThrow("garage manager");
    await call(assignJob, h.auth, { jobId: ref.id, employeeId: h.e.id, expected: null });
    await call(assignJob, m.auth, { jobId: taken.id, employeeId: h.e.id, expected: m.e.id });
    await expect(call(setJobPrices, h.auth, { jobId: ref.id, reason: "Customer asked", mainPaise: 100_00 })).rejects.toThrow("garage manager writes the price");
    await call(updateStaffDetails, f.admin, { employeeId: h.e.id, work: null });
    expect((await db.collection(COLLECTIONS.employees()).doc(h.e.id).get()).data()).toMatchObject({ work: null, team: "both" });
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
  it("deletes someone who left for good: only the name stays, with what they were paid", async () => {
    const f = await floor(), a = await f.person("Asha", { phone: "9800000777", phoneKey: "9800000777" }), other = await f.person("Bina"), done = await f.job({ status: "DELIVERED", assignedEmployeeId: a.e.id, leadName: "Asha" });
    await getAuth().createUser({ uid: a.e.authUid });
    const paidDay = await f.day(a.e, "2026-10-05", {}), looseDay = await f.day(a.e, "2026-11-05", {}), hers = await f.day(other.e, "2026-11-05", {});
    const salary = db.collection(COLLECTIONS.salaries()).doc(`sal-${a.e.id}`);
    await salary.set({ id: salary.id, tenantId: a.e.tenantId, employeeId: a.e.id, employeeName: "Asha", month: "2026-10" });
    await expect(call(deactivateStaffMember, f.admin, { employeeId: a.e.id, forGood: true })).rejects.toThrow("Remove them from the team first");
    await call(deactivateStaffMember, f.admin, { employeeId: a.e.id });
    await expect(call(deactivateStaffMember, other.auth, { employeeId: a.e.id, forGood: true })).rejects.toThrow();
    await call(deactivateStaffMember, f.admin, { employeeId: a.e.id, forGood: true });
    const left = (await db.collection(COLLECTIONS.employees()).doc(a.e.id).get()).data()!;
    expect(left).toMatchObject({ name: "Asha", phone: "", active: false });
    expect(left["erasedAt"]).toBeTruthy();
    for (const k of ["phoneKey", "email", "pay", "work"]) expect(left[k]).toBeUndefined();
    expect([(await paidDay.get()).exists, (await looseDay.get()).exists, (await hers.get()).exists, (await salary.get()).exists]).toEqual([true, false, true, true]);
    expect((await done.get()).data()).toMatchObject({ leadName: "Asha" });
    await expect(getAuth().getUser(a.e.authUid)).rejects.toThrow();
    await expect(call(restoreStaffMember, f.admin, { employeeId: a.e.id })).rejects.toThrow("deleted for good");
    await call(deactivateStaffMember, f.admin, { employeeId: a.e.id, forGood: true });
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
