"use client";
import { parseSavedJobsView, JOBS_VIEW_KEY, type SavedJobsView } from "../../../lib/jobs-view-state";
import { useMinuteNow } from "@autodeck/ui/clock";
import { membershipCoveredLabel, visitTiming, hasTimingLabel } from "@autodeck/core";
import Link from "next/link";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { ServiceJob, JobStatus } from "@autodeck/core";
import { useAdminAuth } from "../../../lib/auth-context";
import { getStudioConfig } from "../../../lib/studio-service";
import { bayLabel } from "../../../lib/bay-label";
import { BoundedJobsNotice } from "../../../components/BoundedJobsNotice";
import { listenToJobs } from "../../../lib/jobs-service";
import { StatusBadge } from "../../../components/StatusBadge";
import { formatPaise, formatDateTime, formatDayLong, studioToday } from "../../../lib/format";
import { JobBoard, type BoardJob } from "../../../experience/JobBoard";
import { statusLabel } from "../../../lib/status-label";
import { useLabels } from "../../../lib/use-labels";
import { COLLECTIONS } from "@autodeck/database";
import type { Customer, Vehicle, Service } from "@autodeck/core";

const STATUSES: JobStatus[] = ["STANDBY", "PENDING_VEHICLE", "VEHICLE_RECEIVED", "IN_PROGRESS", "QUALITY_CHECK", "READY_FOR_DELIVERY", "DELIVERED", "CANCELLED"];

function todayIST(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}

export default function JobsPage() {
  const { claims } = useAdminAuth();
  const router = useRouter();
  const [jobs, setJobs] = useState<ServiceJob[]>([]);
  const minuteNow = useMinuteNow();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [boundedNote, setBoundedNote] = useState<string | null>(null);

  // Board/List, day and source filters are kept for this tab, so Back from a job returns to the same view.
  const saved = (): SavedJobsView => (typeof window === "undefined" ? {} : (() => { try { return parseSavedJobsView(window.sessionStorage.getItem(JOBS_VIEW_KEY)); } catch { return {}; } })());
  const [status, setStatus] = useState<JobStatus | "">(() => saved().status ?? "");
  const [when, setWhen] = useState<"" | "today" | "upcoming">(() => saved().when ?? "today");
  const [view, setView] = useState<"board" | "list">(() => saved().view ?? "board");
  const [source, setSource] = useState<"" | "booking" | "walkin">(() => saved().source ?? "");
  useEffect(() => {
    try { window.sessionStorage.setItem(JOBS_VIEW_KEY, JSON.stringify({ status, when, view, source })); } catch { /* storage unavailable: view just resets */ }
  }, [status, when, view, source]);
  const [search, setSearch] = useState("");
  const [team, setTeam] = useState<"" | "studio" | "garage">("");
  const [showAllStandby, setShowAllStandby] = useState(false);

  useEffect(() => {
    if (!claims) return undefined;
    setLoading(true);
    return listenToJobs(
      claims.tenantId,
      (data) => {
        setJobs(data);
        setLoading(false);
      },
      (err) => {
        setError(err.message);
        setLoading(false);
      },
      setBoundedNote,
    );
  }, [claims]);

  const [bays, setBays] = useState<Array<{ id: string; name: string; bayType?: string }>>([]);
  const studioKey = Array.from(new Set(jobs.map((j) => j.studioId))).sort().join(",");
  useEffect(() => {
    if (!studioKey) return;
    let live = true;
    void Promise.all(studioKey.split(",").map((id) => getStudioConfig(id).catch(() => null))).then((cfgs) => {
      if (live) setBays(cfgs.flatMap((c) => c?.bays ?? []));
    });
    return () => { live = false; };
  }, [studioKey]);

  const customerNames = useLabels(COLLECTIONS.customers(), jobs.map((j) => j.customerId), (d) => (d as Customer).name);
  const vehicleRegs = useLabels(COLLECTIONS.vehicles(), jobs.map((j) => j.vehicleId), (d) => (d as Vehicle).registrationNumber);
  const serviceNames = useLabels(COLLECTIONS.services(), jobs.map((j) => j.serviceId), (d) => (d as Service).name);

  const today = todayIST();
  const garageBays = useMemo(() => new Set(bays.filter((b) => b.bayType === "general").map((b) => b.id)), [bays]);
  const isGarage = (j: ServiceJob) => Boolean(j.bayId && garageBays.has(j.bayId));
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return jobs.filter((j) => {
      if (status && j.status !== status) return false;
      // "Today" means active today, not merely started today - a multi-day
      // job (e.g. a PPF service) started on an earlier date is still active
      // on every day through its estimatedEndDate. A car still in the studio
      // past its estimate stays on today's floor until delivered.
      const carriedOver = j.scheduledDate <= today && j.status !== "DELIVERED" && j.status !== "CANCELLED";
      if (when === "today" && !(carriedOver || (j.scheduledDate <= today && j.estimatedEndDate >= today))) return false;
      if (when === "upcoming" && j.scheduledDate <= today) return false;
      if (source === "booking" && j.isWalkIn) return false;
      if (source === "walkin" && !j.isWalkIn) return false;
      if (team === "garage" && !(j.bayId && garageBays.has(j.bayId))) return false;
      if (team === "studio" && j.bayId && garageBays.has(j.bayId)) return false;
      if (q) {
        const haystack = [j.id, j.customerId, j.vehicleId, customerNames[j.customerId], vehicleRegs[j.vehicleId]]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [jobs, status, when, source, team, garageBays, search, today, customerNames, vehicleRegs]);

  if (error) return <p className="error">{error}</p>;

  if (loading) return <div className="ax-panel" role="status">Loading the studio floor...</div>;
  const activeToday = jobs.filter((j) => j.scheduledDate <= today && j.estimatedEndDate >= today);
  // Every started job counts, whatever day it was booked for: an older unfinished job is still in the studio.
  const awaiting = activeToday.filter((j) => j.status === "PENDING_VEHICLE").length;
  // The board's last column is today's hand-overs only; older delivered jobs stay in the list view.
  const boardJobs = filtered.filter((j) => j.status !== "DELIVERED" || studioToday(new Date(j.updatedAt)) === today);

  const timingOf = (j: ServiceJob) => { const t = visitTiming(j, minuteNow); return !hasTimingLabel(t) || j.status === "STANDBY" ? undefined : { label: t.label, tone: t.tone, attention: t.needsAttention }; };
  const toBoard = (j: ServiceJob): BoardJob => ({
    timing: timingOf(j),
    id: j.id,
    status: j.status,
    plate: vehicleRegs[j.vehicleId] ?? "-",
    customer: customerNames[j.customerId] ?? "Customer",
    service: serviceNames[j.serviceId] ?? "Service",
    bay: j.status !== "STANDBY" ? bayLabel(j.bayId, bays) : undefined,
    when: j.status === "STANDBY" ? `Waiting since ${formatDateTime(j.standbyArrivedAt ?? j.createdAt)}` : formatDateTime(j.scheduledAt),
    walkIn: j.isWalkIn,
    payment: membershipCoveredLabel(j) ?? j.paymentStatus,
    garage: isGarage(j),
  });
  const open = (id: string) => router.push(`/jobs/${id}`);

  return (
    <div className="ax-page">
      <BoundedJobsNotice note={boundedNote} />
      <header className="ax-page-head">
        <div>
          <p className="ax-label">{formatDayLong(today)}</p>
          <h1>On the floor</h1>
        </div>
        <div className="ax-team" role="group" aria-label="Team">
          {([["", "Everyone"], ["studio", "Studio"], ["garage", "Garage"]] as const).map(([v, l]) => <button key={l} type="button" aria-pressed={team === v} onClick={() => setTeam(v)}>{l}</button>)}
        </div>
      </header>

      {jobs.some(j=>j.status==="STANDBY") && <section className="ax-panel" aria-label="Standby waiting queue">
        <h2>Arrived - standby</h2><p className="ax-note">Arrival order. No bay reserved.</p>
        {(() => { const q = jobs.filter(j => j.status === "STANDBY").sort((a,b) => (a.standbyArrivedAt ?? a.createdAt).localeCompare(b.standbyArrivedAt ?? b.createdAt) || a.id.localeCompare(b.id)); return (showAllStandby ? q : q.slice(0, 4)).map((j,i) => <button key={j.id} className="ax-button ax-standby-row" onClick={() => open(j.id)}><span className="ax-standby-n">{i+1}</span><span className="ax-standby-plate">{vehicleRegs[j.vehicleId] ?? "Vehicle"}</span><span className="ax-standby-svc">{serviceNames[j.serviceId] ?? "Service"}</span><span className="ax-standby-when">{new Date(j.standbyArrivedAt ?? j.createdAt).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}</span></button>).concat(q.length > 4 ? [<button key="more" type="button" className="ax-standby-more" onClick={() => setShowAllStandby(v => !v)}>{showAllStandby ? "Show fewer" : `Show all ${q.length}`}</button>] : []); })()}
        {!jobs.some(j => j.status === "STANDBY") ? <p>No cars waiting.</p> : null}
      </section>}
      <div className="ax-toolbar">
        <div className="ax-fchips" role="group" aria-label="Filters">
          <button type="button" className="ax-fchip" aria-pressed={view === "board"} onClick={() => setView(view === "board" ? "list" : "board")}>{view === "board" ? "Board" : "List"}</button>
          {([["today", "Today"], ["upcoming", "Upcoming"], ["", "All days"]] as const).map(([v, l]) => <button key={l} type="button" className="ax-fchip" aria-pressed={when === v} onClick={() => setWhen(v)}>{l}</button>)}
          {([["booking", "Booked"], ["walkin", "Walk-in"]] as const).map(([v, l]) => <button key={v} type="button" className="ax-fchip" aria-pressed={source === v} onClick={() => setSource(source === v ? "" : v)}>{l}</button>)}
        </div>
        {view === "list" && (
          <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value as JobStatus | "")}>
            <option value="">All statuses</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>{statusLabel(s)}</option>
            ))}
          </select>
        )}
        <input className="ax-search" type="search" aria-label="Search" placeholder="Search plate, customer or job" value={search} onChange={(e) => setSearch(e.target.value)} />
        <span className="ax-count">Showing {filtered.length} of {jobs.length} jobs</span>
      </div>

      {loading ? (
        <JobBoard jobs={[]} loading onOpen={open} />
      ) : jobs.length === 0 ? (
        <div className="ax-empty">
          <p className="ax-title">No jobs yet</p>
          <p>Jobs appear here as bookings are confirmed and walk-ins are checked in.</p>
        </div>
      ) : view === "board" ? (
        <>
          <JobBoard jobs={boardJobs.map(toBoard)} onOpen={open} />
          <p className="ax-note">Orange is studio, grey is garage. {awaiting ? <><Link href="/coming-in">{awaiting === 1 ? "1 car" : `${awaiting} cars`} still to arrive today</Link>.</> : null}</p>
        </>
      ) : filtered.length === 0 ? (
        <div className="ax-empty"><p className="ax-title">No matches</p><p>Try another date, source or search.</p></div>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Scheduled</th>
              <th>Status</th>
              <th>Vehicle</th>
              <th>Customer</th>
              <th>Service</th>
              <th>Bay</th>
              <th>Payment</th>
              <th style={{ textAlign: "right" }}>Total</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((j) => (
              <tr key={j.id} className="row-link" tabIndex={0} role="link" aria-label={`Open job for ${vehicleRegs[j.vehicleId] ?? "vehicle"}`} onKeyDown={e=>{if(e.key==="Enter")open(j.id);}} onClick={() => open(j.id)}>
                <td>{formatDateTime(j.scheduledAt)}{j.isWalkIn ? <span className="ax-muted"> · Walk-in</span> : null}</td>
                <td><StatusBadge label={j.status} />{timingOf(j) ? <div className={`ax-jc-timing ax-jc-timing--${timingOf(j)!.tone}`} data-attention={timingOf(j)!.attention ? "true" : "false"}>{timingOf(j)!.label}</div> : null}</td>
                <td className="ax-data">{vehicleRegs[j.vehicleId] ?? "-"}</td>
                <td>{customerNames[j.customerId] ?? "-"}</td>
                <td>{serviceNames[j.serviceId] ?? "-"}</td>
                <td>{bayLabel(j.bayId, bays) ?? ""}</td>
                <td><StatusBadge label={membershipCoveredLabel(j) ?? j.paymentStatus} /></td>
                <td className="ax-data" style={{ textAlign: "right" }}>{formatPaise(j.totalAmount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
