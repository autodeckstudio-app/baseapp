"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { FIRST_STUDIO_ID, payDue, workedOn, type AttendanceRecord, type Employee, type ServiceJob, type StaffAsk, type StaffMonth } from "@autodeck/core";
import { listenToAttendance, markAttendance } from "../../../lib/attendance-service";
import { listenToJobs } from "../../../lib/jobs-service";
import { formatDate, formatPlate, studioToday } from "../../../lib/format";
import { addStaffMember, deactivateStaffMember, decideLeave, decideOvertime, eraseStaffMember, getStaffPay, listStaff, paySalary, renameStaffMember, restoreStaffMember, setStaffPay, setStaffPin, setStaffWork, undoSalary, updateStaffRole } from "../../../lib/staff-service";
import { useAdminAuth } from "../../../lib/auth-context";
import { shiftMonth } from "../../../experience/shifts-today";
import { carName, workName } from "../../../lib/office-board";
import { StaffPanel, type StaffCar } from "../../../experience/StaffPanel";
import { AddStaffPanel, TeamView } from "../../../experience/TeamView";

const OVER = ["DELIVERED", "CANCELLED"];
const RECENT = 10;

export default function StaffPage() {
  const { claims, user } = useAdminAuth();
  const today = studioToday(), thisMonth = today.slice(0, 7), lastMonth = shiftMonth(thisMonth, -1);
  const studioId = claims?.studioId ?? FIRST_STUDIO_ID;
  const [staff, setStaff] = useState<Employee[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [records, setRecords] = useState<AttendanceRecord[] | null>([]);
  const [jobs, setJobs] = useState<ServiceJob[]>([]);
  const [month, setMonth] = useState(thisMonth);
  const [months, setMonths] = useState<Record<string, StaffMonth[] | "failed">>({});
  const [asks, setAsks] = useState<StaffAsk[]>([]);
  const [at, setAt] = useState<string | null>(null);
  const [open, setOpen] = useState<"person" | "add" | null>(null);

  const refresh = useCallback(async () => {
    if (!claims) return;
    // The owner's own record is not a team member to manage.
    try { setStaff((await listStaff(claims.tenantId)).filter((e) => !e.erasedAt && (e.role === "studio" || (e.authUid !== user?.uid && (!e.email || e.email.toLowerCase() !== user?.email?.toLowerCase()))))); setFailed(false); } catch { setFailed(true); }
  }, [claims, user]);
  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => (claims ? listenToAttendance(claims.tenantId, studioId, today, setRecords, () => setRecords(null)) : undefined), [claims, studioId, today]);
  useEffect(() => (claims ? listenToJobs(claims.tenantId, setJobs, () => setJobs([])) : undefined), [claims]);

  const readMonth = useCallback((m: string) => getStaffPay(m).then((r) => { setAsks(r.asks ?? []); setMonths((all) => ({ ...all, [m]: r.people })); }, () => setMonths((all) => ({ ...all, [m]: all[m] ?? "failed" }))), []);
  useEffect(() => { if (claims) { void readMonth(lastMonth); void readMonth(thisMonth); } }, [claims, readMonth, thisMonth, lastMonth]);
  const showMonth = (m: string) => { setMonth(m); void readMonth(m); };

  // Cars each person had or worked on, and that came in or moved today. A car still to come is not work yet.
  const carsToday = useMemo(() => {
    const moved = jobs.filter((j) => j.status !== "CANCELLED" && j.status !== "PENDING_VEHICLE" && (studioToday(new Date(j.updatedAt)) === today || studioToday(new Date(j.createdAt)) === today));
    return Object.fromEntries((staff ?? []).map((e) => [e.id, moved.filter((j) => workedOn(j, e)).length]));
  }, [jobs, staff, today]);
  const toCheck = useMemo(() => {
    const m = months[thisMonth];
    return Array.isArray(m) ? Object.fromEntries(m.map((p) => [p.employeeId, p.paid ? 0 : p.pay.days.filter((d) => d.check && d.check !== "overtime").length])) : {};
  }, [months, thisMonth]);

  const carsMonth = useMemo(() => {
    const m = months[thisMonth];
    return Array.isArray(m) ? Object.fromEntries(m.map((p) => [p.employeeId, p.cars])) : {};
  }, [months, thisMonth]);

  const unpaid = useMemo(() => {
    const m = months[lastMonth];
    return { month: lastMonth, people: (Array.isArray(m) ? m : []).filter((p) => p.terms && !p.paid)
      .map((p) => ({ id: p.employeeId, name: p.name, duePaise: payDue({ earnedPaise: p.pay.earnedPaise, overtimePaise: p.pay.overtimePaise, advancePaise: p.advancePaise, extraPaise: 0 }).duePaise })).filter((p) => p.duePaise > 0) };
  }, [months, lastMonth]);

  const person = staff?.find((s) => s.id === at) ?? null;
  const cars = useMemo<StaffCar[]>(() => {
    if (!person) return [];
    const line = (j: ServiceJob, now: boolean) => ({ id: j.id, title: carName(j), sub: [workName(j) === carName(j) ? "" : workName(j), now ? (j.vehicleSnapshot?.registrationNumber ? formatPlate(j.vehicleSnapshot.registrationNumber) : "") : formatDate(j.updatedAt)].filter(Boolean).join(", "), now });
    const theirs = jobs.filter((j) => j.status !== "CANCELLED" && workedOn(j, person)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    const has = theirs.filter((j) => !OVER.includes(j.status) && j.assignedEmployeeId === person.id);
    return [...has.map((j) => line(j, true)), ...theirs.filter((j) => !has.includes(j)).slice(0, RECENT).map((j) => line(j, false))];
  }, [jobs, person]);
  const read = months[month];
  const data = read === "failed" ? read : read?.find((p) => p.employeeId === at) ?? (read ? { employeeId: at ?? "", name: "", active: true, terms: person?.pay ?? null, pay: { workingDays: 0, halves: 0, earnedPaise: 0, overtimeMinutes: 0, overtimePaise: 0, days: [] }, advancePaise: 0, cars: 0, paid: null } : null);

  // Every write goes through the server, which checks again that the caller is the owner.
  const then = async (work: Promise<unknown>) => { await work; await refresh(); };
  const thenMonth = async (work: Promise<unknown>) => { await work; await Promise.all([refresh(), readMonth(month)]); };
  return (
    <>
      <TeamView staff={staff} records={records} carsToday={carsToday} carsMonth={carsMonth} toCheck={toCheck} asks={asks} answer={{
        leave: (id, a) => thenMonth(decideLeave(id, a)),
        overtime: (employeeId, date, yes, minutes) => thenMonth(decideOvertime({ employeeId, date, yes, minutes })),
      }} failed={failed} onAdd={() => setOpen("add")} unpaid={unpaid} onOpen={(id, m) => { setAt(id); setOpen("person"); showMonth(m ?? thisMonth); }} />
      <StaffPanel key={at ?? ""} person={person} today={records?.find((r) => r.employeeId === at)} day={today} month={month} data={data} cars={cars} open={open === "person"} onMonth={showMonth} onClose={() => setOpen(null)}
        act={{
          rename: (e, name) => then(renameStaffMember(e.id, name)),
          work: (e, work) => then(setStaffWork(e.id, work)),
          pin: (e, phone, pin) => then(setStaffPin(e.id, phone, pin)),
          day: (e, d) => thenMonth(markAttendance({ employeeId: e.id, date: d.date, status: d.status, notes: d.note, ...(d.times ? { times: d.times } : {}) })),
          overtime: (e, o) => thenMonth(decideOvertime({ employeeId: e.id, ...o })),
          terms: (e, t) => thenMonth(setStaffPay(e.id, t)),
          pay: (e, { extraNote, ...s }) => thenMonth(paySalary({ employeeId: e.id, ...s, ...(extraNote ? { extraNote } : {}) })),
          unpay: (e, m) => thenMonth(undoSalary(e.id, m)),
          remove: (e) => then(deactivateStaffMember(e.id)),
          restore: (e) => thenMonth(restoreStaffMember(e.id)),
          erase: (e) => thenMonth(eraseStaffMember(e.id)),
          join: (e) => thenMonth(updateStaffRole(e.id, "studio", FIRST_STUDIO_ID)),
        }} />
      <AddStaffPanel open={open === "add"} onClose={() => setOpen(null)} onAdd={async ({ name, phone, work, pin }) => {
        const { employeeId } = await addStaffMember({ name, phone, role: "studio", studioId: FIRST_STUDIO_ID });
        try {
          if (work) await setStaffWork(employeeId, work);
          await setStaffPin(employeeId, phone, pin);
        } catch (err) {
          throw new Error(`${name} was added, but not finished (${err instanceof Error ? err.message : "try again"}). Open them in the list to set the PIN.`);
        } finally { await Promise.all([refresh(), readMonth(thisMonth)]); }
      }} />
    </>
  );
}
