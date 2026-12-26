"use client";
// The finish needs another look: one free visit, tied to this one. The customer is told and picks the time.
import { useState } from "react";
import type { ServiceJob } from "@autodeck/core";
import { giveFreeCheck } from "../lib/bookings-service";
import { Row, Rows } from "../experience/office-kit";
import { Chips } from "../experience/floor-view";
import { Said, useSaving } from "../experience/use-saving";

const TIMES = [["60", "1 hour"], ["120", "2 hours"], ["240", "Half day"], ["480", "Full day"]] as const;
type Minutes = (typeof TIMES)[number][0];

export function FreeCheck({ job, serviceName }: { job: ServiceJob; serviceName: string }) {
  const lines = job.lines?.length ? job.lines.map((l) => ({ id: l.serviceId, name: l.name })) : [{ id: job.serviceId, name: serviceName }];
  const [open, setOpen] = useState(false), [service, setService] = useState(lines[0]?.id ?? job.serviceId), [minutes, setMinutes] = useState<Minutes>("60"), [made, setMade] = useState<string | null>(null);
  const { busy, said, run } = useSaving();
  const last = made ?? job.freeCheck?.bookingId ?? null;
  if (job.checkOf) return <Rows><Row href={`/jobs/${job.checkOf}`} title="Free check" sub="Looks at the work done on this visit" end="First visit" /></Rows>;
  if (job.status !== "DELIVERED") return null;
  if (last && !open) return <><Rows><Row href={`/bookings/${last}`} title="Free check given" sub="See it, or pick the time for them" end="Open" /></Rows><button type="button" className="of-link" onClick={() => setOpen(true)}>Give another one</button></>;
  if (!open) return <section className="of-card of-strip"><b>Something not right?</b><button type="button" className="of-btn of-btn--small" onClick={() => setOpen(true)}>Give a free check</button></section>;
  return (
    <section className="of-card of-block">
      <span className="of-label">Free check</span>
      {lines.length > 1 ? <Chips label="Which work" value={service} options={lines.map((l) => [l.id, l.name] as const)} onPick={setService} /> : null}
      <Chips label="How long" value={minutes} options={TIMES} onPick={setMinutes} />
      <p className="of-soft">Nothing to pay. They are told now and pick the time, or you pick it for them.</p>
      <div className="of-acts">
        <button type="button" className="of-btn of-btn--main" disabled={busy} onClick={() => void run(async () => { setMade((await giveFreeCheck({ jobId: job.id, serviceId: service, minutes: Number(minutes) })).bookingId); }, "Given. The customer is told.").then((ok) => { if (ok) setOpen(false); })}>{busy ? "Saving" : "Give the free check"}</button>
        <button type="button" className="of-btn" disabled={busy} onClick={() => setOpen(false)}>Not now</button>
      </div>
      <Said said={said} />
    </section>
  );
}
