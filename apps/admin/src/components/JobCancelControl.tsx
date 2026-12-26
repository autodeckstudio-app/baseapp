"use client";
// Stop a car's work before hand-back (QA D1, D2). They pay for the work done and the product used, nothing by default.
// Paid online already, the rest goes back at once; not paid enough yet, the price comes down to that amount.
import { useState } from "react";
import { httpsCallable } from "firebase/functions";
import { rupeesToPaise, type ServiceJob } from "@autodeck/core";
import { Named, Sec } from "../experience/office-kit";
import { Said, useSaving } from "../experience/use-saving";
import { useAdminAuth } from "../lib/auth-context";
import { functions } from "../lib/firebase";
import { formatPaise } from "../lib/format";

const paidSoFar = (j: ServiceJob): number => j.paymentStatus === "paid" ? j.totalAmount : j.paymentStatus === "partial" && j.combinedSettlement ? j.totalAmount - j.combinedSettlement.balanceDuePaise : 0;

export function JobCancelControl({ job }: { job: ServiceJob }) {
  const { user, claims, loading } = useAdminAuth();
  const [open, setOpen] = useState(false), [amount, setAmount] = useState("");
  const { busy, said, run } = useSaving();
  if (loading || !user || claims?.tenantId !== job.tenantId || claims.role !== "admin" || job.visitId || job.status === "DELIVERED" || job.status === "CANCELLED") return null;
  // Work has not started on a booked car: cancelling the booking does it, by its rules.
  if (job.bookingId && ["PENDING_VEHICLE", "STANDBY", "VEHICLE_RECEIVED"].includes(job.status)) return null;
  const typed = amount.trim() ? rupeesToPaise(amount) : 0, paid = paidSoFar(job), tooMuch = typed !== null && typed >= job.totalAmount && typed > paid;
  const label = typed === null || tooMuch ? "Stop the work" : paid > typed ? `Stop and give back ${formatPaise(paid - typed)}` : typed > paid ? `Stop, ${formatPaise(typed - paid)} left to pay` : "Stop, nothing to pay";
  const stop = () => run(async () => (await httpsCallable<object, { bayHeld?: boolean; leftPaise?: number; refundPaise?: number }>(functions, "cancelStartedJob")({ jobId: job.id, reason: "Work stopped early", ...(typed ? { payPaise: typed } : {}) })).data,
    (r) => r.leftPaise ? `Saved. ${formatPaise(r.leftPaise)} left to pay. Mark the car ready when it can go.` : [r.refundPaise ? `Stopped. Say yes to the ${formatPaise(r.refundPaise)} refund on the booking.` : "Stopped.", r.bayHeld ? "The bay is kept until the car has left." : ""].filter(Boolean).join(" "),
  ).then((ok) => { if (ok) { setOpen(false); setAmount(""); } });

  if (!open) return <><section className="of-card of-strip"><b>Stop the work</b><button type="button" className="of-btn of-btn--small" onClick={() => setOpen(true)}>Stop</button></section><Said said={said} /></>;
  return (
    <Sec title="Stop the work">
      <section className="of-card of-block">
        <Named name="They pay for work done and product used, in rupees" hint={tooMuch ? `Less than ${formatPaise(job.totalAmount)}, the price they agreed to` : "Leave empty for nothing"}>
          <input inputMode="decimal" autoFocus value={amount} placeholder="0" onChange={(e) => setAmount(e.target.value)} />
        </Named>
        <div className="of-acts">
          <button type="button" className="of-btn of-btn--main" disabled={busy || typed === null || tooMuch} onClick={() => void stop()}>{label}</button>
          <button type="button" className="of-btn" disabled={busy} onClick={() => setOpen(false)}>Close</button>
        </div>
        <Said said={said} />
      </section>
    </Sec>
  );
}
