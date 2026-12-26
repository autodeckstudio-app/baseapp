"use client";
// The price of a visit that was paid online, in part or in full. Lower: saved at once, and what was paid too much goes back.
// Higher: the customer says yes in the app, or said it to us already.
import { useState } from "react";
import { rupeesToPaise, type ServiceJob } from "@autodeck/core";
import { Named, Sec } from "../experience/office-kit";
import { Said, useSaving } from "../experience/use-saving";
import { approveServiceRefund } from "../lib/bookings-service";
import { answerExtraWork, askForMore, lowerTotal } from "../lib/extra-work-service";
import { formatPaise } from "../lib/format";

export function ChangeTotal({ job }: { job: ServiceJob }) {
  const [open, setOpen] = useState(false), [total, setTotal] = useState(""), [why, setWhy] = useState("");
  const { busy, said, run } = useSaving();
  if (!job.combinedPayment || job.visitId || ["DELIVERED", "CANCELLED"].includes(job.status)) return null;
  const typed = total.trim() ? rupeesToPaise(total) : null, by = typed === null ? 0 : typed - job.totalAmount, bookingId = job.bookingId;
  const close = () => { setOpen(false); setTotal(""); setWhy(""); };
  const lower = () => run(async () => {
    const r = await lowerTotal(job.id, -by);
    if (r.removalId && bookingId) await approveServiceRefund(bookingId, r.removalId).catch(() => { throw new Error("The price is lower now. The refund still needs your yes on the booking."); });
    return r;
  }, (r) => (r.refundPaise ? `Saved. ${formatPaise(r.refundPaise)} goes back to them.` : "Saved. They have less to pay.")).then((ok) => { if (ok) close(); });
  const more = (agreed: boolean) => run(async () => {
    const r = await askForMore(job.id, why.trim(), Math.round((by * 100) / (100 + job.priceBreakdown.taxRatePercent)));
    if (agreed) await answerExtraWork(r.approvalId, "approved");
  }, agreed ? "Added to what is left to pay." : "Sent. It counts after they say yes.").then((ok) => { if (ok) close(); });

  return (
    <Sec title="Total">
      <section className="of-card of-block">
        {!open ? <div className="of-kv"><span>{formatPaise(job.totalAmount)}</span><button type="button" className="of-link" onClick={() => setOpen(true)}>Change</button></div> : <>
          <Named name="New total in rupees"><input inputMode="decimal" autoFocus value={total} placeholder={String(job.totalAmount / 100)} onChange={(e) => setTotal(e.target.value)} /></Named>
          {by > 0 ? <Named name="What for? The customer reads this"><input value={why} maxLength={80} onChange={(e) => setWhy(e.target.value)} /></Named> : null}
          <div className="of-acts">
            {by < 0 ? <button type="button" className="of-btn of-btn--main" disabled={busy} onClick={() => void lower()}>{job.paymentStatus === "paid" ? `Give back ${formatPaise(-by)}` : `Lower by ${formatPaise(-by)}`}</button> : null}
            {by > 0 ? <><button type="button" className="of-btn of-btn--main" disabled={busy || !why.trim()} onClick={() => void more(false)}>{`Ask for ${formatPaise(by)} more`}</button><button type="button" className="of-btn" disabled={busy || !why.trim()} onClick={() => void more(true)}>They said yes already</button></> : null}
            <button type="button" className="of-btn" disabled={busy} onClick={close}>Close</button>
          </div>
        </>}
        <Said said={said} />
      </section>
    </Sec>
  );
}
