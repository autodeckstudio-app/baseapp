"use client";
import{VisitScheduleControl}from'./VisitScheduleControl';
import {VisitBayControl} from "./VisitBayControl";
import {JoinVisit} from "./JoinVisit";
import { useEffect, useRef, useState } from "react";
import { httpsCallable } from "firebase/functions";
import {jobStageCommand,mayGoHomeUnpaid} from "@autodeck/core";
import type { ServiceJob, StudioConfig } from "@autodeck/core";
import { doc, getDoc } from "firebase/firestore";
import { COLLECTIONS } from "@autodeck/database";
import { functions, db } from "../lib/firebase";
import { useAdminAuth } from "../lib/auth-context";
import { DeliveryDeclaration } from "./DeliveryDeclaration";

type Slot = { date: string; startTime: string; startAt: string };
const NEXT: Record<string, string> = { PENDING_VEHICLE: "Car is here", VEHICLE_RECEIVED: "Start work", IN_PROGRESS: "Work done, check it", QUALITY_CHECK: "Car is ready", READY_FOR_DELIVERY: "Hand over car" };
const label = (slot: Slot) => new Date(slot.startAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) + " IST";

export function JobControls({ job, routeId }: { job: ServiceJob; routeId?: string }) {
  const [bays, setBays] = useState<{id: string; name: string}[]>([]);
  const [operation, setOperation] = useState<"enqueue" | "admit" | "rework" | null>(null);
  const [bay, setBay] = useState("");
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [pick, setPick] = useState<Slot | null>(null);
  // The armed advance confirm is an IDENTITY TOKEN, not a flag: it names the
  // job, the stage and the operator it was affirmed for, and the confirm UI
  // renders ONLY while all three still match - synchronously at render time,
  // so a route move, a live stage flip or an account switch can never let an
  // old affirmation ride onto a different action (not even for one render).
  const { user, claims, loading } = useAdminAuth();
  const [advanceConfirm, setAdvanceConfirm] = useState<{ route: string | undefined; jobId: string; status: string; epoch: number } | null>(null);
  // Monotonic operator-scope epoch: bumps on EVERY fingerprint change, either
  // direction - including a same-uid re-scope (A -> B -> A) - so an
  // affirmation armed under an earlier scope can NEVER revive. The
  // fingerprint binds uid + role + tenant + studio AND the provider's
  // verification state: while a newer token is being verified (loading) the
  // retained old claims are NOT affirmable, so every token epoch - even one
  // that resolves back to the SAME scope - disarms and demands a fresh,
  // explicit reaffirm.
  const advanceFpPrev = useRef<string | undefined>(undefined);
  const advanceEpoch = useRef(0);
  const advanceFp = !loading && user && claims ? `${user.uid}|${claims.role}|${claims.tenantId}|${claims.studioId ?? ""}` : "none";
  if (advanceFpPrev.current !== advanceFp) { advanceFpPrev.current = advanceFp; advanceEpoch.current += 1; }
  // Kill a stale armed affirmation BEFORE the JSX branches below can skip it:
  // a wrong route, a superseded operator-scope epoch, or a live job/status
  // move - including a terminal round-trip (READY -> DELIVERED -> READY)
  // where the {next ? ...} branch unmounts the check entirely - disarms it
  // on THIS render, not one effect later.
  if (advanceConfirm && (advanceConfirm.route !== routeId || advanceConfirm.epoch !== advanceEpoch.current || advanceConfirm.jobId !== job.id || advanceConfirm.status !== job.status)) {
    setAdvanceConfirm(null);
  }
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  async function prepareStandby() {
    if(busy) return;
    setOperation("admit"); setBusy(true); setError(null);
    try {
      const [c, s] = await Promise.all([getDoc(doc(db, COLLECTIONS.studioConfig(), job.studioId)), getDoc(doc(db, COLLECTIONS.services(), job.serviceId))]);
      const config = c.data() as StudioConfig | undefined;
      setBays((config?.bays ?? []).filter(b => b.active && b.bayType === s.data()?.requiredBayType));
    } catch (err) { setError(err instanceof Error ? err.message : "Could not load bays."); }
    finally { setBusy(false); }
  }
  async function perform() {
    if(busy) return;
    setBusy(true); setError(null);
    try {
      if (operation === "rework") await httpsCallable(functions, "advanceJobStatus")({ jobId: job.id, rework: true, ...jobStageCommand(job,true) });
      else await httpsCallable(functions, "standbyBooking")({ jobId: job.id, action: operation, ...(operation === "admit" ? { bayId: bay } : {}) });
      setOperation(null);
    } catch (err) { setError(err instanceof Error ? err.message : "Could not update job."); }
    finally { setBusy(false); }
  }
  async function loadSlots() {
    if(busy) return;
    setOpen(true); setBusy(true); setError(null); setPick(null); setDone(null);
    try {
      const startDate = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
      const result = await httpsCallable<unknown, { slots: Slot[] }>(functions, "getAvailability")({ serviceId: job.serviceId, studioId: job.studioId, startDate, lookAheadDays: 14 });
      setSlots(result.data.slots.filter(slot => Date.parse(slot.startAt) > Date.now()));
    } catch (err) { setError(err instanceof Error ? err.message : "Could not load upcoming slots."); }
    finally { setBusy(false); }
  }
  async function advance() {
    if(busy) return;
    setBusy(true); setError(null); setDone(null);
    try { await httpsCallable(functions, "advanceJobStatus")({ jobId: job.id, ...jobStageCommand(job) }); setAdvanceConfirm(null); }
    catch (err) { setError(err instanceof Error ? err.message : "Could not update the stage."); }
    finally { setBusy(false); }
  }
  async function move() {
    if (!pick || !job.bookingId || busy) return;
    setBusy(true); setError(null);
    try {
      await httpsCallable(functions, "rescheduleBooking")({ bookingId: job.bookingId, newDate: pick.date, newTime: pick.startTime, idempotencyKey: `admin-${job.id}-${Date.now()}` });
      setOpen(false); setPick(null); setDone("Booking rescheduled. The booking and job now use the new slot.");
    } catch (err) { setError(err instanceof Error ? err.message : "Could not reschedule. Reload the available times."); }
    finally { setBusy(false); }
  }
  const next = NEXT[job.status];
  const paidOrLater = job.paymentStatus === "paid" || mayGoHomeUnpaid(job);
  if (!next && job.status !== "STANDBY") return null;
  return <section className="ax-card" style={{ display: "grid", gap: 12, padding: 20 }}>
    <h2 className="ax-label">Job controls</h2>
    <JoinVisit job={job}/>
    {job.visitId?<><VisitBayControl job={job}/><VisitScheduleControl job={job}/></>:null}
    {error ? <p role="alert">{error}</p> : null}
    {done ? <p role="status">{done}</p> : null}
    {operation ? <div style={{display: "grid", gap: 8}}>
      <p>{operation === "enqueue" ? "Mark arrived - standby? This releases the old bay reservation. No slot or service start is promised." : operation === "rework" ? "Send this car back to Work in progress so it can be redone?" : "Admit the next standby car at the actual time? The server checks queue order, bay occupancy and upcoming reservations."}</p>
      {operation === "admit" ? <select aria-label="Standby bay" value={bay} onChange={e => setBay(e.target.value)}><option value="">Choose a compatible bay</option>{bays.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select> : null}
      <button className="ax-button ax-button--primary" disabled={busy || (operation === "admit" && !bay)} onClick={() => void perform()}>Confirm {operation === "enqueue" ? "standby arrival" : operation === "rework" ? "send back" : "admission"}</button>
      <button className="ax-button" disabled={busy} onClick={() => setOperation(null)}>Cancel</button>
    </div> : null}
    {!job.visitId&&job.status === "STANDBY" ? <><p>Waiting since {new Date(job.standbyArrivedAt ?? job.createdAt).toLocaleString("en-IN", {timeZone: "Asia/Kolkata"})}. No bay or time reserved.</p><button className="ax-button ax-button--primary" disabled={busy} onClick={() => void prepareStandby()}>Admit from standby</button></> : null}
    {job.status === "PENDING_VEHICLE" && job.bookingId ? <button className="ax-button" disabled={busy || Date.parse(job.scheduledAt) > Date.now()} onClick={() => setOperation("enqueue")}>Arrived - standby</button> : null}
    {!job.visitBayPause&&job.status === "QUALITY_CHECK" ? <button type="button" className="ax-inline-add" style={{ justifySelf: "start" }} disabled={busy} onClick={() => setOperation("rework")}>Not up to standard? Send back for rework</button> : null}
    {job.status === "READY_FOR_DELIVERY" && !paidOrLater ? <p role="status">{job.totalAmount === 0 ? "Settle the membership-covered visit before marking delivered." : "Collect and confirm full payment before marking delivered."}</p> : null}
    {next&&!job.visitBayPause&&!(job.visitId&&job.status==='PENDING_VEHICLE') ? <>{advanceConfirm ? (job.status === "READY_FOR_DELIVERY" ? <DeliveryDeclaration key={`${job.id}:${job.vehicleId}`} job={job} onDelivered={() => setAdvanceConfirm(null)} onCancel={() => setAdvanceConfirm(null)} /> : <div style={{ display: "grid", gap: 8 }}><p>{next}? This updates the studio, admin and customer tracker.</p><button className="ax-button ax-button--primary" disabled={busy} onClick={() => void advance()}>Confirm {next.toLowerCase()}</button><button className="ax-button" disabled={busy} onClick={() => setAdvanceConfirm(null)}>Cancel</button></div>) : <button className={job.status === "READY_FOR_DELIVERY" ? "ax-button" : "ax-button ax-button--primary"} disabled={busy || (job.status === "READY_FOR_DELIVERY" && !paidOrLater)} onClick={() => job.status === "READY_FOR_DELIVERY" ? setAdvanceConfirm({ route: routeId, jobId: job.id, status: job.status, epoch: advanceEpoch.current }) : void advance()}>{next}</button>}</> : null}
    {!job.visitId&&job.status === "PENDING_VEHICLE" && job.bookingId ? <>
      <p>Late arrival? Move this booking to an upcoming slot before check-in. Same booking and job kept.</p>
      {!open ? <button className="ax-button" disabled={busy} onClick={() => void loadSlots()}>Reschedule</button> : <>
        {busy ? <p role="status">Loading or saving...</p> : null}
        {!busy && !error && slots.length === 0 ? <p>No upcoming slots in the next 14 days.</p> : null}
        <div style={{ display: "grid", gap: 8, maxHeight: 280, overflowY: "auto" }}>{slots.map(slot => <button key={slot.startAt} className={pick?.startAt === slot.startAt ? "ax-button ax-button--primary" : "ax-button"} aria-pressed={pick?.startAt === slot.startAt} disabled={busy} onClick={() => setPick(slot)}>{label(slot)}</button>)}</div>
        {pick ? <><p>Move this booking to {label(pick)}? Bay capacity will be checked again before saving.</p><button className="ax-button ax-button--primary" disabled={busy} onClick={() => void move()}>Confirm reschedule</button></> : null}
        <button className="ax-button" disabled={busy} onClick={() => void loadSlots()}>Reload available times</button>
        <button className="ax-button" disabled={busy} onClick={() => { setOpen(false); setPick(null); }}>Cancel</button>
      </>}
    </> : null}
  </section>;
}
