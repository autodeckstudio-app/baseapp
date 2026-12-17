"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { FIRST_STUDIO_ID, STAFF_TEAM_LABEL } from "@autodeck/core";
import type { AttendanceRecord, Employee, ServiceJob, StaffAccessRequest } from "@autodeck/core";
import { listenToAttendance } from "../../../lib/attendance-service";
import { listenToJobs } from "../../../lib/jobs-service";
import { studioToday } from "../../../lib/format";
import { ShiftsToday } from "../../../experience/ShiftsToday";
import { listStaff, listAccessRequests, decideAccessRequest, addStaffMember, updateStaffRole, deactivateStaffMember, setStaffTeam } from "../../../lib/staff-service";
import { useAdminAuth } from "../../../lib/auth-context";
import { TeamView } from "../../../experience/TeamView";

export default function StaffPage() {
  const { claims } = useAdminAuth();
  const [staff, setStaff] = useState<Employee[]>([]);
  const [requests, setRequests] = useState<StaffAccessRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!claims) return;
    try {
      setStaff(await listStaff(claims.tenantId));
      setRequests(await listAccessRequests(claims.tenantId).catch(() => []));
    } catch {
      setError("Couldn't load the team.");
    } finally {
      setLoading(false);
    }
  }, [claims]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // All three writes go through server callables that re-check the caller is
  // an admin; this page only collects intent.
  async function run(action: () => Promise<unknown>, ok: string, fail: string) {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await action();
      setMessage(ok);
      await refresh();
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : fail);
    } finally {
      setBusy(false);
    }
  }

  const today = studioToday();
  const studioId = claims?.studioId ?? FIRST_STUDIO_ID;
  const [records, setRecords] = useState<AttendanceRecord[] | null>([]);
  const [jobs, setJobs] = useState<ServiceJob[]>([]);
  useEffect(() => {
    if (!claims) return undefined;
    return listenToAttendance(claims.tenantId, studioId, today, setRecords, () => setRecords(null));
  }, [claims, studioId, today]);
  useEffect(() => {
    if (!claims) return undefined;
    return listenToJobs(claims.tenantId, setJobs, () => setJobs([]));
  }, [claims]);
  // Cars each person has worked on today: jobs assigned to them that came in or moved today.
  const carsByEmployee = useMemo(() => {
    const out: Record<string, number> = {};
    for (const j of jobs) {
      if (!j.assignedEmployeeId || j.status === "CANCELLED") continue;
      if (studioToday(new Date(j.updatedAt)) !== today && studioToday(new Date(j.createdAt)) !== today) continue;
      out[j.assignedEmployeeId] = (out[j.assignedEmployeeId] ?? 0) + 1;
    }
    return out;
  }, [jobs, today]);

  return (
    <TeamView
      today={<ShiftsToday staff={staff} records={records} carsByEmployee={carsByEmployee} />}
      staff={staff}
      requests={requests}
      onDecide={(r, decision, role) => void run(() => decideAccessRequest(r.uid, decision, role), decision === "approve" ? `${r.name} approved. They can open the studio app now.` : `${r.name} declined.`, "Couldn't save that decision.")}
      loading={loading}
      error={error}
      message={message}
      busy={busy}
      onAdd={({ name, email, phone, role }) =>
        void run(
          () => addStaffMember({ name, email, ...(phone === undefined ? {} : { phone }), role, studioId: role === "studio" ? FIRST_STUDIO_ID : null }),
          `${name} can now sign in with Google as ${email}.`,
          "Couldn't add them.",
        )
      }
      onRole={(emp, role) =>
        void run(
          () => updateStaffRole(emp.id, role, role === "studio" ? (emp.studioId ?? FIRST_STUDIO_ID) : null),
          `${emp.name} now has ${role === "admin" ? "Office" : "Studio"} access.`,
          "Couldn't change their access.",
        )
      }
      onTeam={(emp, team) =>
        void run(
          () => setStaffTeam(emp.id, team),
          team === "both" ? `${emp.name} now sees the whole floor first.` : `${emp.name} now sees the ${STAFF_TEAM_LABEL[team]} floor first.`,
          "Couldn't change their team.",
        )
      }
      onRemove={(emp) => void run(() => deactivateStaffMember(emp.id), `${emp.name} can no longer sign in.`, "Couldn't remove their access.")}
    />
  );
}
