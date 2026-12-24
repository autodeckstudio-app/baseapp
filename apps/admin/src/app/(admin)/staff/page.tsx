"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { FIRST_STUDIO_ID, type AttendanceRecord, type Employee, type ServiceJob } from "@autodeck/core";
import { getEmployeeAttendance, listenToAttendance, markAttendance } from "../../../lib/attendance-service";
import { listenToJobs } from "../../../lib/jobs-service";
import { studioToday } from "../../../lib/format";
import { addStaffMember, deactivateStaffMember, listStaff, setStaffPin, setStaffTeam } from "../../../lib/staff-service";
import { useAdminAuth } from "../../../lib/auth-context";
import { AddStaffPanel, StaffPanel, TeamView } from "../../../experience/TeamView";

export default function StaffPage() {
  const { claims } = useAdminAuth();
  const today = studioToday();
  const studioId = claims?.studioId ?? FIRST_STUDIO_ID;
  const [staff, setStaff] = useState<Employee[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [records, setRecords] = useState<AttendanceRecord[] | null>([]);
  const [jobs, setJobs] = useState<ServiceJob[]>([]);
  const [month, setMonth] = useState<{ id: string; rows: AttendanceRecord[] | "failed" } | null>(null);
  const [at, setAt] = useState<string | null>(null);
  const [open, setOpen] = useState<"person" | "add" | null>(null);

  const refresh = useCallback(async () => {
    if (!claims) return;
    try { setStaff(await listStaff(claims.tenantId)); setFailed(false); } catch { setFailed(true); }
  }, [claims]);
  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => (claims ? listenToAttendance(claims.tenantId, studioId, today, setRecords, () => setRecords(null)) : undefined), [claims, studioId, today]);
  useEffect(() => (claims ? listenToJobs(claims.tenantId, setJobs, () => setJobs([])) : undefined), [claims]);

  const readMonth = useCallback((id: string) => {
    setMonth(null);
    getEmployeeAttendance(id, today.slice(0, 7)).then((r) => setMonth({ id, rows: r.records }), () => setMonth({ id, rows: "failed" }));
  }, [today]);

  // Cars each person worked on today: given to them, and came in or moved today.
  const carsToday = useMemo(() => {
    const out: Record<string, number> = {};
    for (const j of jobs) {
      if (!j.assignedEmployeeId || j.status === "CANCELLED") continue;
      if (studioToday(new Date(j.updatedAt)) !== today && studioToday(new Date(j.createdAt)) !== today) continue;
      out[j.assignedEmployeeId] = (out[j.assignedEmployeeId] ?? 0) + 1;
    }
    return out;
  }, [jobs, today]);

  // Every write goes through the server, which checks again that the caller is the owner.
  const then = async (work: Promise<unknown>) => { await work; await refresh(); };
  return (
    <>
      <TeamView staff={staff} records={records} carsToday={carsToday} failed={failed} onAdd={() => setOpen("add")} onOpen={(id) => { setAt(id); setOpen("person"); readMonth(id); }} />
      <StaffPanel key={at ?? ""} person={staff?.find((s) => s.id === at) ?? null} today={records?.find((r) => r.employeeId === at)} day={today} month={month?.id === at ? month?.rows ?? null : null} open={open === "person"} onClose={() => setOpen(null)}
        act={{
          team: (e, team) => then(setStaffTeam(e.id, team)),
          pin: (e, phone, pin) => then(setStaffPin(e.id, phone, pin)),
          mark: async (e, date, status, note) => { await markAttendance({ employeeId: e.id, date, status, ...(note ? { notes: note } : {}) }); readMonth(e.id); },
          remove: (e) => then(deactivateStaffMember(e.id)),
        }} />
      <AddStaffPanel open={open === "add"} onClose={() => setOpen(null)} onAdd={async ({ name, phone, team, pin }) => {
        const { employeeId } = await addStaffMember({ name, phone, role: "studio", studioId: FIRST_STUDIO_ID });
        try {
          if (team !== "both") await setStaffTeam(employeeId, team);
          await setStaffPin(employeeId, phone, pin);
        } catch (err) {
          throw new Error(`${name} was added, but not finished (${err instanceof Error ? err.message : "try again"}). Open them in the list to set the PIN.`);
        } finally { await refresh(); }
      }} />
    </>
  );
}
