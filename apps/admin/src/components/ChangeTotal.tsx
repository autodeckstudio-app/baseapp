"use client";
// The price of any car's visit, until it is settled at the desk. Lower: saved at once. An unpaid link for the old price closes
// by itself, and what was paid too much goes back. Higher: the customer says yes in the app, or said it to us already.
import { useState } from "react";
import { rupeesToPaise, type ServiceJob } from "@autodeck/core";
import { Named, Row } from "../experience/office-kit";
import { Said, useSaving } from "../experience/use-saving";
import { approveServiceRefund } from "../lib/bookings-service";
import { answerExtraWork, askForMore, lowerTotal, raiseAgreed } from "../lib/extra-work-service";
import { formatPaise } from "../lib/format";

export function ChangeTotal({ job }: { job: ServiceJob }) {
  const [open, setOpen] = useState(false), [total, setTotal] = useState(""), [why, setWhy] = useState("");
  const { busy, said, run } = useSaving();
  const home = job.status === "DELIVERED", paid = job.paymentStatus === "paid";
  if (job.visitId || job.settlementKind || job.totalAmount <= 0 || job.status === "CANCELLED" || !["unpaid", "partial", "paid"].includes(job.paymentStatus) || (paid && (home || !job.combinedPayment))) return null;
  const typed = total.trim() ? rupeesToPaise(total) : null, by = typed === null ? 0 : typed - job.totalAmount, bookingId = job.bookingId;
  const close = () => { setOpen(false); setTotal(""); setWhy(""); };
  const lower = () => run(async () => {
    const r = await lowerTotal(job.id, -by);
    if (r.removalId && bookingId) await approveServiceRefund(bookingId, r.removalId).catch(() => { throw new Error("The price is lower now. The refund still needs your yes on the booking."); });
    return r;
  }, (r) => (r.refundPaise ? `Saved. ${formatPaise(r.refundPaise)} goes back to them.` : "Saved. They have less to pay.")).then((ok) => { if (ok) close(); });
  const more = (agreed: boolean) => run(async () => {
    const beforeTax = Math.round((by * 100) / (100 + job.priceBreakdown.taxRatePercent));
    if (agreed && !job.combinedPayment) return raiseAgreed(job, beforeTax, why.trim());
    const r = await askForMore(job.id, why.trim(), beforeTax);
    if (agreed) await answerExtraWork(r.approvalId, "approved");
  }, agreed ? "Added to what is left to pay." : "Sent. It counts after they say yes.").then((ok) => { if (ok) close(); });

  if (!open) return <Row title="Change the total" sub={said?.ok ? said.text : ""} end="Change" onPress={() => setOpen(true)} />;
  return (
    <div className="of-in of-write">
      <Named name="New total in rupees"><input className="of-field" inputMode="decimal" autoFocus value={total} placeholder={String(job.totalAmount / 100)} onChange={(e) => setTotal(e.target.value)} /></Named>
      {by > 0 && home ? <p className="of-soft">The car went home, so the total can only go down.</p> : by > 0 ? <Named name="What for? The customer reads this"><input className="of-field" value={why} maxLength={80} onChange={(e) => setWhy(e.target.value)} /></Named> : null}
      <div className="of-acts">
        {by < 0 ? <button type="button" className="of-btn of-btn--main" disabled={busy} onClick={() => void lower()}>{paid ? `Give back ${formatPaise(-by)}` : `Lower by ${formatPaise(-by)}`}</button> : null}
        {by > 0 && !home ? <><button type="button" className="of-btn of-btn--main" disabled={busy || !why.trim()} onClick={() => void more(false)}>{`Ask for ${formatPaise(by)} more`}</button><button type="button" className="of-btn" disabled={busy || !why.trim()} onClick={() => void more(true)}>They said yes already</button></> : null}
        <button type="button" className="of-btn" disabled={busy} onClick={close}>Close</button>
      </div>
      <Said said={said} />
    </div>
  );
}
