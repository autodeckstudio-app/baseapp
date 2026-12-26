"use client";
// The evening before: a bigger job's car can come early and stand outside until its day. One line on the booking, one button on the car.
import { useState } from "react";
import { cameBeforeItsDay, isBiggerVisit, isKeptOutside, startsWord, type Booking, type ServiceJob } from "@autodeck/core";
import { earlyDrop } from "../lib/bookings-service";
import { formatDayLong, studioToday } from "../lib/format";

function useEarlyDrop(bookingId: string | null | undefined) {
  const [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null);
  const send = async (step: "plan" | "undo" | "here") => {
    if (!bookingId || busy) return;
    setBusy(true); setError(null);
    try { await earlyDrop(bookingId, step); } catch (e) { setError(e instanceof Error ? e.message : "Not saved. Try again."); } finally { setBusy(false); }
  };
  return { busy, error, send };
}

/** On the booking: say for the customer that the car comes the evening before. */
export function EveningBefore({ booking, job }: { booking: Booking; job: ServiceJob | null }) {
  const { busy, error, send } = useEarlyDrop(booking.id);
  const day = job?.dropOffDay ?? booking.dropOffDay ?? null;
  if (job && isKeptOutside(job)) return <p className="of-soft">The car is here already. It waits for its time.</p>;
  if (!job || !cameBeforeItsDay(job, studioToday()) || (!day && !isBiggerVisit(booking.cancelCategories ?? []))) return null;
  return <>
    {day ? <p className="of-soft">They bring it {formatDayLong(day)}, before closing.</p> : null}
    <button type="button" className="of-link" disabled={busy} onClick={() => void send(day ? "undo" : "plan")}>{day ? "Not the evening before" : "They bring it the evening before"}</button>
    {error ? <p role="alert" className="of-error">{error}</p> : null}
  </>;
}

/** On the car: it came before its day, so it stays outside and its bay is kept. */
export function KeepForItsDay({ job }: { job: ServiceJob }) {
  const { busy, error, send } = useEarlyDrop(job.bookingId);
  if (isKeptOutside(job)) return <p>Parked with us. {startsWord(job, Date.now())}.</p>;
  if (!cameBeforeItsDay(job, studioToday())) return null;
  return <>
    <button type="button" className="of-btn" disabled={busy} onClick={() => void send("here")}>Here early, keep it for its day</button>
    {error ? <p role="alert">{error}</p> : null}
  </>;
}
