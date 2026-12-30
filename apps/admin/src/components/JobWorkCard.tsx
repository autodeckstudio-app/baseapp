"use client";
// One car, side by side: what the garage did, what the studio did, and the one bill. It fills itself from the ticks the
// team makes on the floor, so there is nothing to write down or lock here (owner, 25 Dec 2026).
import { useState, type ReactNode } from "react";
import { httpsCallable } from "firebase/functions";
import { isFreeCheck, AREA_LABEL, goesHomeOn, hasPlannedEnd, mayGoHomeUnpaid, paidByClub, partProgress, workParts, type ApprovalRequest, type Booking, type ServiceJob, type WorkPart } from "@autodeck/core";
import { Row, Rows, Sec } from "../experience/office-kit";
import { formatDate, formatPaise } from "../lib/format";
import { functions } from "../lib/firebase";
import { useJobServices } from "../lib/use-job-services";

const OPEN = ["IN_PROGRESS", "QUALITY_CHECK"];
const TEAMS = [["garage", "Garage"], ["studio", "Studio"]] as const;

const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

export function JobWorkCard({ job, approvals, booking, children }: { job: ServiceJob; approvals: ApprovalRequest[]; booking: Booking | null; /** Under the bill: changing its total. */ children?: ReactNode }) {
  const agreed = approvals.filter((a) => a.status === "approved");
  const services = useJobServices(job, approvals);
  const [ask, setAsk] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!services) return <p className="of-soft" role="status">Loading the work</p>;
  const parts = workParts({ serviceId: job.serviceId, lines: job.lines, checkOf: job.checkOf, workLines: job.workLines ?? (booking?.quoteStatus === "approved" ? booking.sentQuote?.lines : undefined) }, (id) => services.get(id), approvals);
  const amounts = [
    ...(job.lines?.length ? job.lines : [{ name: services.get(job.serviceId)?.name ?? "Service", price: job.priceBreakdown?.subtotal ?? job.totalAmount - job.additionalWorkDelta }]).map((l, i) => ({ id: `l${i}`, name: l.name, paise: l.price })),
    ...agreed.map((a) => ({ id: a.id, name: a.serviceName, paise: a.priceImpact })),
  ];
  // Tax, pickup, offers and the Club are one line; the bill itself has the details.
  const rest = job.totalAmount - amounts.reduce((n, a) => n + a.paise, 0);

  async function markDone(p: WorkPart) {
    setBusy(true); setError(null);
    try {
      const left = partProgress(p, job.workSteps).left.map((s) => s.id);
      await httpsCallable(functions, "saveJobWork")({ jobId: job.id, tick: left });
      setAsk(null);
    } catch (e) { setError(e instanceof Error && e.message ? e.message : "Not saved. Try again."); }
    finally { setBusy(false); }
  }

  const row = (p: WorkPart) => {
    const at = partProgress(p, job.workSteps), fitted = job.fitted?.[p.lineId];
    // Past the final check the work is done, also when nobody ticked it on the floor.
    const past = job.status === "READY_FOR_DELIVERY" || job.status === "DELIVERED", done = at.finished || past;
    const said = [fitted ? `${fitted.name === p.title ? "" : `${fitted.name}, `}${fitted.name === p.title ? AREA_LABEL[fitted.area] : AREA_LABEL[fitted.area].toLowerCase()}` : past && p.fits ? AREA_LABEL[p.fits.area] : "", at.waiting[0] ? `Waiting for ${at.waiting[0].label}` : "", at.last ? `${at.last.byName}, ${when(at.last.at)}` : ""].filter(Boolean).join(". ");
    const can = OPEN.includes(job.status) && !done;
    return (
      <div key={p.lineId}>
        <Row title={p.title} sub={said} end={done ? "Done" : at.done > 0 ? `${at.done} of ${at.total}` : can ? "Mark done" : "Not started"} tone={done ? "ok" : can ? "act" : "plain"} {...(can ? { onPress: () => { setError(null); setAsk(ask === p.lineId ? null : p.lineId); } } : {})} />
        {ask === p.lineId ? (
          <div className="of-in">
            <p className="of-soft">Marks everything on this list as done, in your name.</p>
            <button type="button" className="of-btn" disabled={busy} onClick={() => void markDone(p)}>Yes, all done</button>
            {error ? <p role="alert" className="of-soft">{error}</p> : null}
          </div>
        ) : null}
      </div>
    );
  };
  return (
    <div className="of-trio">
      {TEAMS.map(([team, name]) => { const mine = parts.filter((p) => p.team === team); return mine.length ? <Sec key={team} title={name}><Rows>{mine.map(row)}</Rows></Sec> : null; })}
      {/* A joined visit has one bill for all its services, shown below. */}
      {job.visitId ? null : <Sec title="Bill">
        <Rows>
          {amounts.map((a) => <Row key={a.id} title={a.name} end={formatPaise(a.paise)} tone="plain" />)}
          {rest !== 0 ? <Row title={rest > 0 ? "Tax and pickup" : "Offers and Club"} end={formatPaise(rest)} tone="plain" /> : null}
          <Row title="Total" sub={job.paymentStatus === "paid" ? "Paid" : isFreeCheck(job) ? "Free check" : paidByClub(job, booking) ? "The Club plan pays" : mayGoHomeUnpaid(job) ? "Pays later" : job.paymentStatus === "partial" && job.combinedSettlement ? `${formatPaise(job.combinedSettlement.balanceDuePaise)} left to pay` : "Not paid"} end={formatPaise(job.totalAmount)} tone="plain" />
          {children}
          {hasPlannedEnd(job) && !["DELIVERED", "CANCELLED"].includes(job.status) ? <Row title="Goes home" end={formatDate(goesHomeOn(job))} tone="plain" /> : null}
        </Rows>
      </Sec>}
    </div>
  );
}
