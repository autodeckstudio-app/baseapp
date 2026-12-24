"use client";
// Cars: today's board, any of the coming days, and every visit in one list. A tap opens the car in the side panel.
import { useCallback, useEffect, useMemo, useState } from "react";
import { useMinuteNow } from "@autodeck/ui/clock";
import { FIRST_STUDIO_ID, membershipCoveredLabel, visitCars, type Booking, type Customer, type JobStatus, type ServiceJob, type VisitRequestRead } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { readableErrorMessage } from "@autodeck/ui/readable-error";
import { BoundedJobsNotice } from "../../../components/BoundedJobsNotice";
import { CAR_WAIT, carFromRecord, noCar, withCars, type StudioBay } from "../../../lib/office-today";
import { boardDays, boardOf, isGarageJob, isOnBoard, jobCard, visitCard, carName, workName, type BoardCard, type Team } from "../../../lib/office-board";
import { Board, Chips, Seg, VisitRows, type VisitRow } from "../../../experience/floor-view";
import { JobPanel, VisitPanel, type PanelJob } from "../../../experience/car-panels";
import { Note } from "../../../experience/office-kit";
import { bayLabel } from "../../../lib/bay-label";
import { listenToBookings } from "../../../lib/bookings-service";
import { listenToJobs } from "../../../lib/jobs-service";
import { getExpectedVisits } from "../../../lib/office-queues";
import { getStudioConfig } from "../../../lib/studio-service";
import { useAdminAuth } from "../../../lib/auth-context";
import { formatDate, formatPaise, formatPlate, studioToday } from "../../../lib/format";
import { JOBS_VIEW_KEY, parseSavedJobsView, type SavedJobsView } from "../../../lib/jobs-view-state";
import { statusLabel } from "../../../lib/status-label";
import { useRecords } from "../../../lib/use-labels";

const STATUSES: JobStatus[] = ["STANDBY", "PENDING_VEHICLE", "VEHICLE_RECEIVED", "IN_PROGRESS", "QUALITY_CHECK", "READY_FOR_DELIVERY", "DELIVERED", "CANCELLED"];
const VIEWS = [["board", "Board"], ["list", "All visits"]] as const;
const TEAMS = [["", "Everyone"], ["studio", "Studio"], ["garage", "Garage"]] as const;
const PAGE = 40;

type Person = { name: string; phone: string };
const personOf = (d: unknown): Person | null => ({ name: (d as Customer).name, phone: (d as Customer).phone });
const nobody = (): Person | null => null;
const saved = (): SavedJobsView => { try { return parseSavedJobsView(window.sessionStorage.getItem(JOBS_VIEW_KEY)); } catch { return {}; } };

export default function CarsPage() {
  const { claims } = useAdminAuth();
  const now = useMinuteNow();
  const today = studioToday(new Date(now));
  const studioId = claims?.studioId ?? FIRST_STUDIO_ID;

  // The view is kept for this tab, so Back from a visit returns to the same place.
  const [view, setView] = useState<"board" | "list">("board");
  const [when, setWhen] = useState<"" | "today" | "upcoming">("");
  const [status, setStatus] = useState<JobStatus | "">("");
  const [source, setSource] = useState<"" | "booking" | "walkin">("");
  const [team, setTeam] = useState<Team>("");
  const [search, setSearch] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const [picked, setPicked] = useState<string | null>(null);
  const [read, setRead] = useState(false);
  useEffect(() => {
    const s = saved();
    if (s.view) setView(s.view);
    if (s.when) setWhen(s.when);
    if (s.status) setStatus(s.status);
    if (s.source) setSource(s.source);
    // The bookings week grid and a new booking open a day with ?day=YYYY-MM-DD.
    const day = new URLSearchParams(window.location.search).get("day");
    if (day && /^\d{4}-\d{2}-\d{2}$/.test(day)) { setPicked(day); setView("board"); }
    setRead(true);
  }, []);
  useEffect(() => { if (read) try { window.sessionStorage.setItem(JOBS_VIEW_KEY, JSON.stringify({ status, when, view, source })); } catch { /* storage unavailable: the view just resets */ } }, [read, status, when, view, source]);
  const day = picked ?? today;

  const [jobs, setJobs] = useState<ServiceJob[] | null>(null);
  const [quotes, setQuotes] = useState<Record<string, Booking["quoteStatus"]>>({});
  const [bays, setBays] = useState<StudioBay[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [boundedNote, setBoundedNote] = useState<string | null>(null);
  const [quotesFailed, setQuotesFailed] = useState(false);
  useEffect(() => {
    if (!claims) return undefined;
    void getStudioConfig(studioId).then((c) => setBays(c?.bays ?? []), () => undefined);
    const stops = [
      listenToJobs(claims.tenantId, setJobs, (e) => setError(e.message), setBoundedNote),
      listenToBookings(claims.tenantId, (rows) => { setQuotes(Object.fromEntries(rows.map((b) => [b.id, b.quoteStatus]))); setQuotesFailed(false); }, () => setQuotesFailed(true)),
    ];
    return () => stops.forEach((stop) => stop());
  }, [claims, studioId]);

  // Visits customers booked in the app: they become a job when the car arrives.
  const [visits, setVisits] = useState<{ day: string; rows: VisitRequestRead[] | null; failed: boolean }>({ day: "", rows: null, failed: false });
  useEffect(() => {
    if (!claims || !read) return undefined;
    let alive = true;
    setVisits({ day, rows: null, failed: false });
    getExpectedVisits(studioId, day).then((r) => { if (alive) setVisits({ day, rows: r.requests, failed: false }); }, () => { if (alive) setVisits({ day, rows: null, failed: true }); });
    return () => { alive = false; };
  }, [claims, studioId, day, read]);

  const garageBays = useMemo(() => new Set(bays.filter((b) => b.bayType === "general").map((b) => b.id)), [bays]);
  const quoteOf = useCallback((j: ServiceJob) => (j.bookingId ? quotes[j.bookingId] : undefined), [quotes]);
  // One car is one card, however many services it is in for.
  const all = useMemo(() => visitCars(jobs ?? []), [jobs]);
  const mine = useMemo(() => all.filter((j) => {
    if (view === "board") return isOnBoard(j, day, today) && (!team || j.parts.some((p) => (team === "garage") === isGarageJob(p, garageBays, quoteOf(p))));
    if (status && j.status !== status) return false;
    if (when === "today" && !(j.scheduledDate <= today && (j.estimatedEndDate >= today || (j.status !== "DELIVERED" && j.status !== "CANCELLED")))) return false;
    if (when === "upcoming" && j.scheduledDate <= today) return false;
    return !source || (source === "walkin") === Boolean(j.isWalkIn);
  }), [all, view, day, today, team, garageBays, quoteOf, status, when, source]);

  const cars = useRecords(COLLECTIONS.vehicles(), useMemo(() => [...mine.map((j) => j.vehicleId), ...(visits.rows ?? []).map((v) => v.vehicleId)], [mine, visits.rows]), carFromRecord, noCar);
  const people = useRecords(COLLECTIONS.customers(), useMemo(() => mine.map((j) => j.customerId), [mine]), personOf, nobody);
  const shown = useMemo(() => withCars(mine, cars), [mine, cars]);

  const columns = useMemo(() => boardOf([
    ...shown.map((j) => ({ ...jobCard(j, quoteOf(j), today, now), ...(j.vehicleId in cars || j.vehicleSnapshot ? {} : { car: CAR_WAIT }) })),
    // Which team a visit goes to is decided when the car arrives, so both see it.
    ...(visits.day === day ? visits.rows ?? [] : []).map((v) => visitCard(v, cars[v.vehicleId])),
  ]), [shown, cars, quoteOf, today, now, visits, day]);

  const found = useMemo(() => {
    if (view !== "list") return [];
    const q = search.toLowerCase().replace(/\s/g, "");
    return shown.filter((j) => !q || [j.id, carName(j), j.vehicleSnapshot?.registrationNumber, people[j.customerId]?.name, people[j.customerId]?.phone, workName(j)].filter(Boolean).join(" ").toLowerCase().replace(/\s/g, "").includes(q));
  }, [view, shown, search, people]);
  const rows: VisitRow[] = found.slice(0, limit).map((j) => ({
    id: j.id, car: carName(j), color: j.vehicleSnapshot?.color ?? null, end: j.status === "CANCELLED" ? "Cancelled" : formatPaise(j.totalAmount),
    tone: j.status === "DELIVERED" && j.paymentStatus !== "paid" && j.totalAmount > 0 ? "late" : j.paymentStatus === "paid" ? "ok" : "plain",
    sub: [formatDate(j.scheduledAt).replace(` ${today.slice(0, 4)}`, ""), j.vehicleSnapshot?.registrationNumber ? formatPlate(j.vehicleSnapshot.registrationNumber) : "", people[j.customerId]?.name ?? "", j.status === "CANCELLED" ? "" : statusLabel(j.status)].filter(Boolean).join(", "),
  }));

  // The panel keeps showing its car while it slides away; `open` alone decides whether it is in view.
  const [at, setAt] = useState<{ kind: "job" | "visit"; id: string } | null>(null);
  const [open, setOpen] = useState(false);
  const show = (kind: "job" | "visit", id: string) => { setAt({ kind, id }); setOpen(true); };
  const jobAt = at?.kind === "job" ? withCars(all.filter((j) => j.parts.some((p) => p.id === at.id)), cars)[0] : undefined;
  const panelJob: PanelJob | null = jobAt ? { job: jobAt, quote: quoteOf(jobAt), customer: people[jobAt.customerId] ?? null, bay: bayLabel(jobAt.bayId, bays), covered: jobAt.parts.length === 1 ? membershipCoveredLabel(jobAt) : null } : null;
  const visitAt = at?.kind === "visit" ? visits.rows?.find((v) => v.id === at.id) ?? null : null;

  if (error) return <div role="alert" className="of-pad"><Note title="Cars could not load">{readableErrorMessage(error)} Refresh to try again.</Note></div>;
  return (
    <div className="of-page">
      <h1 className="of-only-read">Cars</h1>
      <div className="of-tools-row">
        <Seg label="View" value={view} options={VIEWS} onPick={(v) => { setView(v); setLimit(PAGE); }} />
        {view === "board"
          ? <Chips label="Day" value={day} options={boardDays(today, day).map((d) => [d.day, d.label] as const)} onPick={(d) => setPicked(d === today ? null : d)} />
          : <input className="of-field" type="search" aria-label="Find a visit" placeholder="Plate, car or name" value={search} onChange={(e) => { setSearch(e.target.value); setLimit(PAGE); }} />}
      </div>
      <BoundedJobsNotice note={boundedNote} />
      {quotesFailed ? <Note title="Quotes could not load">A car waiting on a price may show as not started. Refresh to try again.</Note> : null}
      {view === "board" ? (
        <>
          {visits.failed ? <Note title="Visits booked in the app could not load">Refresh to try again.</Note> : null}
          {jobs ? <Board columns={columns} only={day === today ? undefined : "coming"} onOpen={(c: BoardCard) => show(c.visit ? "visit" : "job", c.key)} /> : <p role="status" className="of-soft">Loading cars</p>}
          {day === today ? <Seg label="Team" value={team} options={TEAMS} onPick={setTeam} /> : null}
        </>
      ) : (
        <>
          <div className="of-filters">
            <Chips label="When" value={when} options={[["", "All days"], ["today", "Today"], ["upcoming", "Coming days"]]} onPick={setWhen} />
            <select className="of-field" aria-label="How it came" value={source} onChange={(e) => setSource(e.target.value as typeof source)}>
              <option value="">All cars</option><option value="booking">Booked</option><option value="walkin">Walked in</option>
            </select>
            <select className="of-field" aria-label="Step" value={status} onChange={(e) => setStatus(e.target.value as JobStatus | "")}>
              <option value="">Any step</option>
              {STATUSES.map((s) => <option key={s} value={s}>{statusLabel(s)}</option>)}
            </select>
          </div>
          {jobs ? <VisitRows rows={rows} more={found.length - rows.length} onOpen={(id) => show("job", id)} onMore={() => setLimit((n) => n + PAGE)} /> : <p role="status" className="of-soft">Loading visits</p>}
        </>
      )}
      <JobPanel at={panelJob} open={open && at?.kind === "job"} now={now} onClose={() => setOpen(false)} />
      <VisitPanel visit={visitAt} car={visitAt ? cars[visitAt.vehicleId] ?? null : null} open={open && at?.kind === "visit"} onClose={() => setOpen(false)} onChanged={(v) => setVisits((old) => ({ ...old, rows: old.rows?.map((r) => (r.id === v.id ? v : r)) ?? null }))} />
    </div>
  );
}
