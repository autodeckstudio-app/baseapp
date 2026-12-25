"use client";
import { useState } from "react";
import { httpsCallable } from "firebase/functions";
import type { ServiceJob } from "@autodeck/core";
import { functions } from "../lib/firebase";

type Slot = { date: string; startTime: string; startAt: string };
const label = (slot: Slot) => new Date(slot.startAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) + " IST";

/** Move a booked car that has not come yet: later the same day, or another day. Only the office can move it to another day once its time has passed. */
export function ChangeTime({ job }: { job: Pick<ServiceJob, "id" | "bookingId" | "serviceId" | "studioId"> }) {
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [pick, setPick] = useState<Slot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  async function loadSlots() {
    if (busy) return;
    setOpen(true); setBusy(true); setError(null); setPick(null); setDone(null);
    try {
      const startDate = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
      const result = await httpsCallable<unknown, { slots: Slot[] }>(functions, "getAvailability")({ serviceId: job.serviceId, studioId: job.studioId, startDate, lookAheadDays: 14 });
      setSlots(result.data.slots.filter((slot) => Date.parse(slot.startAt) > Date.now()));
    } catch (err) { setError(err instanceof Error ? err.message : "Could not load upcoming slots."); }
    finally { setBusy(false); }
  }
  async function move() {
    if (!pick || !job.bookingId || busy) return;
    setBusy(true); setError(null);
    try {
      await httpsCallable(functions, "rescheduleBooking")({ bookingId: job.bookingId, newDate: pick.date, newTime: pick.startTime, idempotencyKey: `admin-${job.id}-${Date.now()}` });
      setOpen(false); setPick(null); setDone("Moved to the new time.");
    } catch (err) { setError(err instanceof Error ? err.message : "Could not reschedule. Reload the available times."); }
    finally { setBusy(false); }
  }
  return <>
    {error ? <p role="alert">{error}</p> : null}
    {done ? <p role="status">{done}</p> : null}
    <p>Coming later? Move it to another time.</p>
    {!open ? <button type="button" className="of-btn" disabled={busy} onClick={() => void loadSlots()}>Change the time</button> : <>
      {busy ? <p role="status">Loading</p> : null}
      {!busy && !error && slots.length === 0 ? <p>No free time in the next 14 days.</p> : null}
      <div className="of-in of-in--tall">{slots.map((slot) => <button type="button" key={slot.startAt} className={pick?.startAt === slot.startAt ? "of-btn of-btn--main" : "of-btn"} aria-pressed={pick?.startAt === slot.startAt} disabled={busy} onClick={() => setPick(slot)}>{label(slot)}</button>)}</div>
      {pick ? <><p>Move this booking to {label(pick)}? </p><button type="button" className="of-btn of-btn--main" disabled={busy} onClick={() => void move()}>Move it</button></> : null}
      <button type="button" className="of-btn" disabled={busy} onClick={() => void loadSlots()}>Check times again</button>
      <button type="button" className="of-btn" disabled={busy} onClick={() => { setOpen(false); setPick(null); }}>Cancel</button>
    </>}
  </>;
}
