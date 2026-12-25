"use client";

import {CombinedReturnPanel} from "./CombinedReturnPanel";
import { refundOwedText } from "../lib/refund-owed-copy";
import { useEffect,useRef,useState } from "react";
import { collection, getDocs, limit, query, where } from "firebase/firestore";
import type { Booking, Payment, ServiceJob } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { adminCancelBooking, settleCancellationFee, settleManualRefund, type CancelSummary } from "../lib/bookings-service";
import { formatPaise } from "../lib/format";

const CANCELLABLE = ["PENDING_VEHICLE", "STANDBY", "VEHICLE_RECEIVED"];

type Choice = "charge" | "waive";
const REASON: Record<Choice, string> = { waive: "Cancelled by the office", charge: "Customer asked to cancel" };

/** Admin-only cancel: one tap shows the money, the next one cancels. Nothing to type. The fee settle buttons come after. */
export function CancelBookingPanel({ booking, job, compact = false }: { booking: Booking; job: ServiceJob | null; compact?: boolean }) {
  const paid = !!booking.advancePaidAt || (!!booking.paymentStatus && booking.paymentStatus !== "unpaid");
  const [open, setOpen] = useState(false);
  // What each answer does to the money. `charge` is worked out only when something was paid.
  const [money, setMoney] = useState<{ waive: CancelSummary; charge: CancelSummary | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [warn, setWarn] = useState<string | null>(null);
  const scope=`${booking.id}:${booking.updatedAt??''}`,scopeRef=useRef(scope),runLock=useRef(false);scopeRef.current=scope;
  useEffect(()=>{setOpen(false);setMoney(null);setMsg(null);setWarn(null);setBusy(false);runLock.current=false;},[scope]);

  // The owed payment is the booking's completed manual payment (cash/UPI/bank):
  // the one the office must return by hand. Provider payments never settle here.
  async function findOwedPaymentId(): Promise<string> {
    // Lazy import, matching bookings-service: a top-level ./firebase import makes
    // every consumer of this panel (including unit tests that only render it)
    // evaluate the production-config guard at module scope.
    const { db } = await import("../lib/firebase");
    const snap = await getDocs(query(collection(db, COLLECTIONS.payments()), where("bookingId", "==", booking.id), where("status", "==", "completed"), limit(10)));
    const manual = snap.docs.map((d) => d.data() as Payment).find((x) => x.method !== "razorpay_payment_link");
    if (!manual) throw new Error("No completed cash/UPI/bank payment found for this booking.");
    return manual.id;
  }

  const settleBlock = (
    <div className="of-acts">
      <button className="of-btn of-btn--main" disabled={busy} onClick={() => run(async () => {
        const pid = await findOwedPaymentId();
        await settleManualRefund(pid, "Given back by the office");
      }, () => setMsg("Saved. Nothing more is owed."))}>I gave the money back</button>
    </div>
  );

  const cancelled = booking.status === "CANCELLED";
  const closed = cancelled || booking.status === "COMPLETED" || booking.status === "EXPIRED";
  const started = !!job && !CANCELLABLE.includes(job.status);

  async function run<T>(fn: () => Promise<T>, done: (r: T) => void) {
    if(runLock.current)return;const currentScope=scope;runLock.current=true;setBusy(true);setWarn(null);setMsg(null);
    try{const result=await fn();if(scopeRef.current===currentScope)done(result);}catch(e){if(scopeRef.current===currentScope)setWarn(e instanceof Error?e.message:"That did not work.");}finally{if(scopeRef.current===currentScope){runLock.current=false;setBusy(false);}}
  }

  if(cancelled&&booking.combinedPayment)return <CombinedReturnPanel bookingId={booking.id} revision={booking.updatedAt}/>;
  if (cancelled) {
    const owed = typeof booking.manualRefundDuePaise === "number" && booking.manualRefundDuePaise > 0 ? booking.manualRefundDuePaise : 0;
    if (!(booking.cancellationFeePaise && booking.cancellationFeePaise > 0)) {
      return owed > 0 ? (
        <section className="of-card of-block" data-testid="refund-owed">
          <span className="of-label">Refund owed</span>
          <p className="of-soft">{refundOwedText(owed)}</p>
          {settleBlock}
          {msg ? <p className="of-said">{msg}</p> : null}
          {warn ? <p className="of-error" role="alert">{warn}</p> : null}
        </section>
      ) : null;
    }
    const st = booking.cancellationFeeStatus;
    return (
      <section className="of-card of-block">
        <span className="of-label">Cancellation fee</span>
        <div className="of-kv"><span>Fee</span><span>{formatPaise(booking.cancellationFeePaise)}</span></div>
        <div className="of-kv"><span>Status</span><span>{st === "due" ? "Due" : st === "collected" ? "Collected" : st === "withheld" ? "Kept from the refund" : st === "waived" ? "Waived" : "Due"}</span></div>
        {owed > 0 ? <p className="of-soft" data-testid="refund-owed">{refundOwedText(owed)}</p> : null}
        {owed > 0 ? settleBlock : null}
        {typeof booking.refundedPaise === "number" && booking.refundedPaise > 0 ? <div className="of-kv"><span>Refunded</span><span>{formatPaise(booking.refundedPaise)}</span></div> : null}
        {(!st || st === "due") ? (
          <div className="of-acts">
            <button className="of-btn of-btn--main" disabled={busy} onClick={() => run(() => settleCancellationFee(booking.id, "collected"), () => setMsg("Marked as collected."))}>They paid the fee</button>
            <button className="of-btn" disabled={busy} onClick={() => run(() => settleCancellationFee(booking.id, "waived"), () => setMsg("Fee waived."))}>Let it go</button>
          </div>
        ) : null}
        {msg ? <p className="of-said">{msg}</p> : null}
        {warn ? <p className="of-error" role="alert">{warn}</p> : null}
      </section>
    );
  }
  if (closed) return null;
  if (compact && booking.visitId) return null; // a joined visit lists its services with a cancel for each
  if (compact && started) return null; // the visit page has its own cancel once work starts

  const look = () => { setOpen(true); void run(async () => {
    const ask = (feeAction: Choice) => adminCancelBooking({ bookingId: booking.id, reason: REASON[feeAction], feeAction, preview: true });
    const waive = await ask("waive");
    return { waive, charge: paid && waive.paidPaise > 0 ? await ask("charge") : null };
  }, setMoney); };
  const cancel = (feeAction: Choice) => run(() => adminCancelBooking({ bookingId: booking.id, reason: REASON[feeAction], feeAction }), () => { setOpen(false); setMoney(null); setMsg("Booking cancelled. The customer is told."); });
  const keep = money?.charge && money.charge.feePaise > 0 ? money.charge : null, lateFee = !keep && money && !money.waive.paidPaise ? money.waive.policyFeePaise : 0;
  const byHand = (m: CancelSummary) => m.refundPaise > 0 && m.method !== "razorpay_payment_link" && m.method !== "combined_original_methods";

  if (started) return <section className="of-card of-strip"><p className="of-soft">Work has started on this job, so it cannot be cancelled from here.</p></section>;
  if (!open) return <section className="of-card of-strip"><b>{msg ?? "Cancel this booking"}</b>{msg ? null : <button type="button" className="of-btn of-btn--small" onClick={look}>Cancel</button>}</section>;
  return (
    <section className="of-card of-block" aria-label="Cancel this booking">
      <p className="of-label">Cancel this booking</p>
      {money ? (
        <>
          <p className="of-soft">{money.waive.paidPaise > 0 ? `They paid ${formatPaise(money.waive.paidPaise)}. ${keep ? "Who is cancelling?" : "All of it goes back."}` : "Nothing was paid. The time is free again."}</p>
          <div className="of-choices">
            <button type="button" disabled={busy} onClick={() => void cancel("waive")}><b>{keep ? "We are" : "Cancel booking"}</b>{money.waive.paidPaise > 0 ? <span>{`Refund ${formatPaise(money.waive.refundPaise)}`}</span> : null}</button>
            {keep ? <button type="button" disabled={busy} onClick={() => void cancel("charge")}><b>The customer is</b><span>{`Keep ${formatPaise(keep.feePaise)}, refund ${formatPaise(keep.refundPaise)}`}</span></button> : null}
            {lateFee > 0 ? <button type="button" disabled={busy} onClick={() => void cancel("charge")}><b>Cancel late</b><span>{`Ask them for ${formatPaise(lateFee)}`}</span></button> : null}
          </div>
          {byHand(money.waive) ? <p className="of-soft">It was not paid online, so you give it back by hand.</p> : money.waive.method === "combined_original_methods" ? <p className="of-soft">It goes back the way they paid, after you approve it.</p> : null}
        </>
      ) : busy ? <p role="status" className="of-soft">Checking what was paid</p> : null}
      {warn ? <><p className="of-error" role="alert">{warn}</p>{booking.visitId && job && compact === false ? <a className="of-btn" href={`/jobs/${encodeURIComponent(job.id)}`}>Open the visit</a> : null}</> : null}
      <button type="button" className="of-text" disabled={busy} onClick={() => { setOpen(false); setMoney(null); setWarn(null); }}>Keep the booking</button>
    </section>
  );
}
