"use client";
import { useState } from "react";
import { httpsCallable } from "firebase/functions";
import type { ServiceJob } from "@autodeck/core";
import { functions } from "../lib/firebase";

type Slot = { date: string; startTime: string; startAt: string };
const say = (at: string, o: Intl.DateTimeFormatOptions) => new Date(at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", ...o });
const dayOf = (at: string) => say(at, { weekday: "short", day: "numeric", month: "short" });
const timeOf = (at: string) => say(at, { hour: "numeric", minute: "2-digit" });
const Chip = ({ on, busy, text, onPress }: { on: boolean; busy: boolean; text: string; onPress: () => void }) => <button type="button" className="of-chip" aria-pressed={on} disabled={busy} onClick={onPress}>{text}</button>;

/** Move a booked car that has not come yet: later the same day, or another day. A kept booking (the car did not come) gets its new time here too. */
export function ChangeTime({ job, first = false }: { job: Pick<ServiceJob, "id" | "bookingId" | "serviceId" | "studioId">; /** It never had a time. */ first?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [pick, setPick] = useState<Slot | null>(null);
  const [date, setDate] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  async function loadSlots() {
    if (busy) return;
    setOpen(true); setBusy(true); setError(null); setPick(null); setDone(null);
    try {
      const startDate = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
      const result = await httpsCallable<unknown, { slots: Slot[] }>(functions, "getAvailability")({ serviceId: job.serviceId, studioId: job.studioId, startDate, lookAheadDays: 14, ...(job.bookingId ? { bookingId: job.bookingId } : {}) });
      const free = result.data.slots.filter((slot) => Date.parse(slot.startAt) > Date.now()).sort((x, y) => x.startAt.localeCompare(y.startAt));
      setSlots(free); setDate(free[0]?.date ?? "");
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
  const days = slots.filter((x, i) => slots.findIndex((y) => y.date === x.date) === i);
  return <>
    {error ? <p role="alert">{error}</p> : null}
    {done ? <p role="status">{done}</p> : null}
    {!open ? <button type="button" className="of-btn" disabled={busy} onClick={() => void loadSlots()}>{first ? "See the times" : "Change the time"}</button> : <div className="of-in">
      {busy && !slots.length ? <p role="status">Loading</p> : null}
      {!busy && !error && !slots.length ? <p>No free time in the next 14 days.</p> : null}
      {slots.length ? <>
        <div className="of-picks" role="group" aria-label="Day">{days.map((d) => <Chip key={d.date} on={d.date === date} busy={busy} text={dayOf(d.startAt)} onPress={() => { setDate(d.date); setPick(null); }} />)}</div>
        <div className="of-picks of-picks--wrap" role="group" aria-label="Time">{slots.filter((x) => x.date === date).map((x) => <Chip key={x.startAt} on={pick?.startAt === x.startAt} busy={busy} text={timeOf(x.startAt)} onPress={() => setPick(x)} />)}</div>
        <button type="button" className="of-btn of-btn--main" disabled={busy || !pick} onClick={() => void move()}>{pick ? `Move to ${dayOf(pick.startAt)}, ${timeOf(pick.startAt)}` : "Pick a time"}</button>
      </> : null}
      <div className="of-acts">
        {error || !slots.length ? <button type="button" className="of-btn" disabled={busy} onClick={() => void loadSlots()}>Check times again</button> : null}
        <button type="button" className="of-btn" disabled={busy} onClick={() => { setOpen(false); setPick(null); }}>Close</button>
      </div>
    </div>}
  </>;
}
