"use client";
import{VisitScheduleControl}from'./VisitScheduleControl';
import {VisitBayControl} from "./VisitBayControl";
import {JoinVisit} from "./JoinVisit";
import { ChangeTime } from "./ChangeTime";
import { KeepForItsDay } from "./early-drop";
import { useRef, useState } from "react";
import { httpsCallable } from "firebase/functions";
import {isKeptOutside,STEP_BUTTON,isOutside,jobStageCommand,mayGoHomeUnpaid,olderLabel,paidByClub} from "@autodeck/core";
import type { Booking, ServiceJob, StudioConfig } from "@autodeck/core";
import { doc, getDoc } from "firebase/firestore";
import { COLLECTIONS } from "@autodeck/database";
import { functions, db } from "../lib/firebase";
import { useAdminAuth } from "../lib/auth-context";
import type { JobWarranty } from "../lib/use-warranty-cards";
import { handOverVisit } from "../lib/visit-service";
import { Tick } from "../experience/office-kit";
import { WarrantyCards } from "./WarrantyCards";

const NEXT: Record<string, string> = { PENDING_VEHICLE: "Car is here", VEHICLE_RECEIVED: "Start work", IN_PROGRESS: "Work done, check it", QUALITY_CHECK: "Car is ready", READY_FOR_DELIVERY: "Hand over car" };
export function JobControls({ job, booking, routeId, warranty, car = "" }: { job: ServiceJob; booking?: Pick<Booking, "membershipWashUsed"> | null; routeId?: string; warranty?: JobWarranty; car?: string }) {
  const [bays, setBays] = useState<{id: string; name: string}[]>([]);
  const [operation, setOperation] = useState<"enqueue" | "admit" | "rework" | null>(null);
  const [bay, setBay] = useState("");
  const [busy, setBusy] = useState(false);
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
  const [off, setOff] = useState<readonly string[]>([]);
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
  async function advance() {
    if(busy) return;
    setBusy(true); setError(null); setDone(null);
    const takenOff = older.filter((p) => off.includes(p.id)).map((p) => ({ targetProtectionId: p.id, expectedRevision: p.revision ?? 0 }));
    try {
      // A free Club wash is closed with the plan first, so the car goes in the same tap.
      const closed = giving && paidByClub(job, booking) ? (await httpsCallable<{ jobId: string }, { updatedAt?: string }>(functions, "settleMembershipCoveredJob")({ jobId: job.id })).data.updatedAt : undefined;
      if (giving && job.visitId) await handOverVisit(job.id);
      else await httpsCallable(functions, "advanceJobStatus")({ jobId: job.id, ...(takenOff.length ? { takenOff } : {}), ...jobStageCommand(closed ? { ...job, updatedAt: closed } : job) });
      setAdvanceConfirm(null);
    }
    catch (err) { setError(err instanceof Error ? err.message : "Could not update the stage."); }
    finally { setBusy(false); }
  }
  const giving = job.status === "READY_FOR_DELIVERY", older = giving && !job.visitId ? warranty?.older ?? [] : [];
  const next = isOutside(job) && job.status === "IN_PROGRESS" ? STEP_BUTTON.dry : isKeptOutside(job) ? "Put in its bay" : NEXT[job.status];
  const paidOrLater = job.paymentStatus === "paid" || mayGoHomeUnpaid(job) || paidByClub(job, booking);
  if (!next && job.status !== "STANDBY") return null;
  return <section className="of-card of-block">
    <h2 className="of-label">Next step</h2>
    {job.visitId?<><VisitBayControl job={job}/><VisitScheduleControl job={job}/></>:null}
    {error ? <p role="alert">{error}</p> : null}
    {done ? <p role="status">{done}</p> : null}
    {operation ? <div className="of-in">
      <p>{operation === "enqueue" ? "The car is here but has no bay yet? Its old booked bay is given back, and no start time is promised." : operation === "rework" ? "Send this car back to be worked on again?" : "Move this car into a free bay now?"}</p>
      {operation === "admit" ? <select aria-label="Standby bay" value={bay} onChange={e => setBay(e.target.value)}><option value="">Choose a bay</option>{bays.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select> : null}
      <button className="of-btn of-btn--main" disabled={busy || (operation === "admit" && !bay)} onClick={() => void perform()}>{operation === "enqueue" ? "Yes, it is waiting" : operation === "rework" ? "Send back" : "Move in"}</button>
      <button className="of-btn" disabled={busy} onClick={() => setOperation(null)}>Cancel</button>
    </div> : null}
    {!job.visitId&&job.status === "STANDBY" ? <><p>Waiting since {new Date(job.standbyArrivedAt ?? job.createdAt).toLocaleString("en-IN", {timeZone: "Asia/Kolkata"})}. No bay kept yet.</p><button className="of-btn of-btn--main" disabled={busy} onClick={() => void prepareStandby()}>Give it a bay</button></> : null}
    {job.status === "PENDING_VEHICLE" && job.bookingId ? <button className="of-btn" disabled={busy || Date.parse(job.scheduledAt) > Date.now()} onClick={() => setOperation("enqueue")}>Here, waiting for a bay</button> : null}
    {job.status === "READY_FOR_DELIVERY" && !paidOrLater ? <p role="status">Take the payment first, or allow pay later just below.</p> : null}
    {giving && warranty ? <WarrantyCards job={job} car={car} cards={warranty} /> : null}
    {next&&!job.visitBayPause&&!(job.visitId&&job.status==='PENDING_VEHICLE') ? <>{advanceConfirm ? (<div className="of-in"><p>{job.visitId ? "Hand the car over, with every job in this visit? The customer sees it too." : "Hand the car over? The customer sees it too."}</p>
      {older.map((p) => <Tick key={p.id} on={off.includes(p.id)} disabled={busy} label={`Old ${olderLabel(p)} was taken off`} onChange={(on) => setOff((o) => (on ? [...o, p.id] : o.filter((x) => x !== p.id)))} />)}
      <button className="of-btn of-btn--main" disabled={busy} onClick={() => void advance()}>Yes, hand it over</button><button className="of-btn" disabled={busy} onClick={() => setAdvanceConfirm(null)}>Cancel</button></div>) : <button className="of-btn of-btn--main" disabled={busy || (giving && !paidOrLater)} onClick={() => giving ? setAdvanceConfirm({ route: routeId, jobId: job.id, status: job.status, epoch: advanceEpoch.current }) : void advance()}>{next}</button>}</> : null}
    <KeepForItsDay job={job} />
    {!job.visitId&&job.status === "PENDING_VEHICLE" && job.bookingId ? <ChangeTime job={job} /> : null}
    {!job.visitBayPause&&job.status === "QUALITY_CHECK" ? <button type="button" className="of-link" disabled={busy} onClick={() => setOperation("rework")}>Not good enough? Send it back</button> : null}
    {advanceConfirm ? null : <JoinVisit job={job}/>}
  </section>;
}
