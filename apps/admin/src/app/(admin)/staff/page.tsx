"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { FIRST_STUDIO_ID, STAFF_TEAM_LABEL } from "@autodeck/core";
import type { AttendanceRecord, Employee, ServiceJob } from "@autodeck/core";
import { listenToAttendance } from "../../../lib/attendance-service";
import { listenToJobs } from "../../../lib/jobs-service";
import { studioToday } from "../../../lib/format";
import { ShiftsToday } from "../../../experience/ShiftsToday";
import { listStaff, addStaffMember, deactivateStaffMember, setStaffTeam, setStaffPin } from "../../../lib/staff-service";
import { useAdminAuth } from "../../../lib/auth-context";
import { TeamView } from "../../../experience/TeamView";

export default function StaffPage() {
  const { claims } = useAdminAuth();
  const [staff, setStaff] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!claims) return;
    try {
      setStaff(await listStaff(claims.tenantId));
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
      loading={loading}
      error={error}
      message={message}
      busy={busy}
      onAdd={({ name, phone, team, pin }) =>
        void run(
          async () => {
            const { employeeId } = await addStaffMember({ name, phone, role: "studio", studioId: FIRST_STUDIO_ID });
            if (team !== "both") await setStaffTeam(employeeId, team);
            try {
              await setStaffPin(employeeId, phone, pin);
            } catch (err) {
              throw new Error(`${name} was added, but the PIN was not saved (${err instanceof Error ? err.message : "try again"}). Use Set PIN.`);
            }
          },
          `${name} is added. They sign in on the studio app with their mobile number and PIN.`,
          "Couldn't add them.",
        )
      }
      onPin={(emp, phone, pin) =>
        void run(() => setStaffPin(emp.id, phone, pin), `New PIN saved for ${emp.name}. They are signed out until they use it.`, "Couldn't save the PIN.")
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
