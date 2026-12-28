"use client";

// The booking half of a visit: slot, cancel with fee, quote for price-on-request items and the
// price breakdown. Shown on the Job page (one detail page per visit) and on the slim booking page
// before check-in. Reads come from the parent; writes are unchanged: setBookingQuote and the
// cancel/settle callables inside CancelBookingPanel.
import { useEffect, useRef, useState } from "react";
import type { Booking, ServiceJob, Service } from "@autodeck/core";
import { bookedTimePassed, keptForNewTime, needsNewTime, noTimeYet, orderOnItsWay, formatDuration, intentKey } from "@autodeck/core";
import { adminCancelBooking, setBookingQuote, decideBookingRescheduleRequest } from "../lib/bookings-service";
import { waitsForPrice } from "../experience/booking-needs";
import { productName } from "../experience/order-desk";
import { DropPriceRequest } from "./DropRequest";
import { EveningBefore } from "./early-drop";
import { ChangeTime } from "./ChangeTime";
import { CancelBookingPanel } from "./CancelBookingPanel";
import { RemoveServicePanel } from "./RemoveServicePanel";
import { StaffQuoteDraftPanel } from "./StaffQuoteDraftPanel";
import { OfficeQuoteAnswer } from "./OfficeQuoteAnswer";
import { NoShowPanel } from "./NoShowPanel";
import { NO_SHOW_REVIEW_ENABLED } from "../lib/backend-features";
import { Fold, Sec } from "../experience/office-kit";
import { formatPaise, formatDayLong, formatTime } from "../lib/format";

export function BookingPanels({ booking, job, service, bayName, onError, compact = false }: { booking: Booking; job: ServiceJob | null; service: Service | null; bayName: string; onError: (m: string | null) => void; compact?: boolean }) {
  const setError = onError;
  const pb = booking.priceBreakdown, noTime = noTimeYet(booking), freeCheck = noTime && Boolean(booking.checkOf);
  const [quoteRupees, setQuoteRupees] = useState("");
  const [decisionBusy, setDecisionBusy] = useState(false);
  const [decisionNote, setDecisionNote] = useState("");
  // Exactly-once: the decision key is tied to the approve/decline intent and
  // survives retries and re-renders; switching intent mints a new key so one
  // key never carries two decisions (the server rejects that as a conflict).
  const decisionKeyRef = useRef<{ intent: string; key: string } | null>(null);
  const bookingRef=useRef(booking.id);bookingRef.current=booking.id;const decisionLock=useRef(false),decisionGeneration=useRef(0);
  useEffect(()=>{decisionGeneration.current++;decisionLock.current=false;setDecisionBusy(false);setDecisionNote("");decisionKeyRef.current=null;return()=>{decisionGeneration.current++}},[booking.id]);
  async function decide(approve: boolean) {
    if (!booking || decisionBusy||decisionLock.current||bookingRef.current!==booking.id||booking.rescheduleRequest?.status!=="pending") return;
    decisionLock.current=true;const generation=decisionGeneration.current,scope=booking.id;const current=()=>decisionGeneration.current===generation&&bookingRef.current===scope;
    setDecisionBusy(true);
    try {
      // The note is part of the decision payload, so it is part of the intent:
      // editing the note after a failed attempt mints a new key, and a retried
      // click with the same note reuses it.
      decisionKeyRef.current = intentKey(decisionKeyRef.current, `${booking.id}:${approve ? "approve" : "decline"}:${decisionNote.trim()}`, () => crypto.randomUUID());
      await decideBookingRescheduleRequest(booking.id, approve, decisionKeyRef.current.key, decisionNote.trim() || undefined);
      if(!current())return;setError(null);
      decisionKeyRef.current = null;
      window.location.reload();
    } catch (e) {
      if(current())setError(e instanceof Error ? e.message : "Could not record the decision.");
    } finally { if(current()){decisionLock.current=false;setDecisionBusy(false);} }
  }

  const [quoteBusy, setQuoteBusy] = useState(false);
  async function submitQuote() {
    if (!booking) return;
    const n = Math.round(Number(quoteRupees) * 100);
    if (!Number.isFinite(n) || n < 100) { setError("Enter the quote in rupees, at least 1."); return; }
    setQuoteBusy(true);
    try {
      await setBookingQuote(booking.id, n);
      setError(null);
      window.location.reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save the quote.");
    } finally { setQuoteBusy(false); }
  }

  // An unpaid price request is ended with "Say no", so the cancel row would only repeat it.
  const canDrop = booking.priceOnRequest === true && !booking.inspectionQuoteId && !job?.visitBayPause && booking.quoteStatus !== "approved" && booking.quoteStatus !== "declined" && ["PENDING", "CONFIRMED"].includes(booking.status) && (!booking.paymentStatus || booking.paymentStatus === "unpaid") && (!job || job.status === "PENDING_VEHICLE" || job.status === "STANDBY");
  // A cancellation that needs a decision comes first; the plain cancel option stays last.
  const cancelWaits = booking.status === "CANCELLED";
  const cancel = <CancelBookingPanel booking={booking} job={job} compact={compact} />;

  return (
    <>
      {noTime ? null : <BookingReference compact={compact} title={compact?"Original booking slot":"Slot"}>
        <div className="of-kv"><span>Date</span><span>{formatDayLong(booking.scheduledDate)}</span></div>
        <div className="of-kv"><span>Time</span><span>{formatTime(booking.scheduledAt)} to {formatTime(booking.estimatedEndAt)}</span></div>
        <div className="of-kv"><span>Length</span><span>{formatDuration(booking.durationMinutes)}</span></div>
        {needsNewTime(booking) ? null : <div className="of-kv"><span>Bay</span><span>{bayName || "Assigned bay"}</span></div>}
        {booking.rescheduleCount > 0 && <div className="of-kv"><span>Moved</span><span>{booking.rescheduleCount} {booking.rescheduleCount === 1 ? "time" : "times"}</span></div>}
      </BookingReference>}

      {booking.rescheduleRequest ? (
        <section className="of-card of-block">
          <span className="of-label">They want another time</span>
          <div className="of-kv"><span>Requested</span><span>{formatDayLong(booking.rescheduleRequest.requestedDate)} at {booking.rescheduleRequest.requestedTime}</span></div>
          <div className="of-kv"><span>Status</span><span>{booking.rescheduleRequest.status === "pending" ? "Waiting for a decision" : booking.rescheduleRequest.status}{booking.rescheduleRequest.decidedAt ? ` · ${formatDayLong(booking.rescheduleRequest.decidedAt.slice(0, 10))}` : ""}</span></div>
          {booking.rescheduleRequest.note ? <div className="of-kv"><span>Customer note</span><span>{booking.rescheduleRequest.note}</span></div> : null}
          {booking.rescheduleRequest.status === "pending" ? (
            <>
              {job?.visitId?<span className="of-soft">Approve with all visit times checked</span>:<p className="of-soft">The price does not change.</p>}
              <div className="of-acts">
                <input className="of-field" aria-label="Note for the customer" placeholder="Add a note" value={decisionNote} onChange={(e) => setDecisionNote(e.target.value)} />
                {job?.visitId?<a className="of-btn of-btn--main" href={`/jobs/${encodeURIComponent(job.id)}#visit-schedule`}>Review visit times</a>:<button type="button" className="of-btn of-btn--main" disabled={decisionBusy} onClick={() => void decide(true)}>Approve move</button>}
                <button type="button" className="of-btn" disabled={decisionBusy} onClick={() => void decide(false)}>Decline</button>
              </div>
            </>
          ) : null}
        </section>
      ) : null}

      {!compact && job?.status === "PENDING_VEHICLE" && booking.status === "CONFIRMED" && !job.visitId && !orderOnItsWay(booking) ? (
        <section className="of-card of-block">
          <span className="of-label">{noTime ? "Pick a time" : needsNewTime(booking) ? (booking.movedByUs ? "Asked for a new time" : "Did not come") : bookedTimePassed(booking, job.status) ? "Running late" : "Change the time"}</span>
          <p className="of-soft">{freeCheck ? "A free check. They pick a time in the app, or you pick it here." : noTime ? "The product is here. They pick a time in the app, or you pick it here." : needsNewTime(booking) ? "The booking is kept until they pick a new time. They can do it in the app, or you pick it here." : bookedTimePassed(booking, job.status) ? keptForNewTime(booking) ? "Not here yet. If it does not come today, the booking waits for a new time." : "Not here yet. If it does not come by closing time, the booking ends by itself." : "Coming later? Move it to another time."}</p>
          <ChangeTime job={job} first={noTime} />
          <EveningBefore booking={booking} job={job} />
        </section>
      ) : null}

      <RemoveServicePanel booking={booking} job={job} />
      {cancelWaits ? cancel : null}

      {NO_SHOW_REVIEW_ENABLED && booking.status === "CANCELLED" && (booking as { missedAt?: string }).missedAt ? <NoShowPanel booking={booking} onError={onError} /> : null}

      {booking.priceOnRequest === true && booking.inspectionQuoteId ? (
        <section className="of-card of-block">
          <span className="of-label">Price</span>
          <div className="of-acts"><a className="of-btn" href="/garage-prices">Open in Quotes</a></div>
        </section>
      ) : null}
      {booking.priceOnRequest === true && !booking.inspectionQuoteId && (
        <section className="of-card of-block">
          <span className="of-label">Price</span>
          <div className="of-kv"><span>{service ? productName(service.name, service.brand ?? null) : "Product"}</span><span>{booking.quoteStatus === "approved" ? "They said yes" : booking.quoteStatus === "quoted" ? "Waiting for their answer" : booking.quoteStatus === "declined" ? "They said no" : "Needs a price"}</span></div>
          {booking.quoteStatus !== "approved" && (
            <div className="of-acts">
              <input className="of-field" inputMode="decimal" aria-label="Price in rupees, before tax" placeholder="₹ Price" value={quoteRupees} onChange={(e) => setQuoteRupees(e.target.value)} />
              <button type="button" className="of-btn of-btn--main" disabled={quoteBusy} onClick={() => void submitQuote()}>{booking.quoteStatus === "quoted" ? "Send new price" : "Send price"}</button>
            </div>
          )}
          {canDrop ? <DropPriceRequest bookingId={booking.id} drop={adminCancelBooking} /> : null}
          <StaffQuoteDraftPanel bookingId={booking.id} quoteStatus={booking.quoteStatus} />
          <OfficeQuoteAnswer booking={booking} />
          {booking.quoteStatus === "quoted" && <><p className="of-soft">{booking.quoteExpiresAt ? `Open until ${formatDayLong(booking.quoteExpiresAt.slice(0, 10))}.` : "Send it again to give it an end date."}</p><p><a className="of-btn" href={`https://app.autodeck.in/bookings/${encodeURIComponent(booking.id)}`} target="_blank" rel="noopener noreferrer">Their answer page</a></p></>}

        </section>
      )}

      {/* No price yet: the block above asks for it, so an empty sum adds nothing. */}
      {waitsForPrice(booking) ? null : <BookingReference compact={compact} title={compact?"Original booking price":"Price"}>
        {!pb ? (
          <>
            <div className="of-kv"><span>Price breakdown</span><span>Not available</span></div>
            <div className="of-kv"><span>Total</span><span>{typeof booking.totalAmount === "number" && Number.isFinite(booking.totalAmount) ? formatPaise(booking.totalAmount) : "Not available"}</span></div>
          </>
        ) : (<>
        <div className="of-kv"><span>{service?.name ?? "Service"}</span><span>{formatPaise(pb.basePrice)}</span></div>
        {pb.scopeAdjustment !== 0 && <div className="of-kv"><span>Size and scope</span><span>{formatPaise(pb.scopeAdjustment)}</span></div>}
        {(pb.addOns ?? []).map((a) => <div className="of-kv" key={a.id}><span>{a.name}</span><span>{formatPaise(a.price)}</span></div>)}
        {typeof pb.membershipDiscount === "number" && Number.isFinite(pb.membershipDiscount) && (
          <div className="of-kv"><span>Club</span><span>-{formatPaise(pb.membershipDiscount)}</span></div>
        )}
        {pb.subtotal !== pb.total ? <div className="of-kv"><span>Subtotal</span><span>{formatPaise(pb.subtotal)}</span></div> : null}
        {pb.roundOffPaise ? <div className="of-kv"><span>Round off</span><span>{formatPaise(pb.roundOffPaise)}</span></div> : null}
        {pb.tax > 0 ? <div className="of-kv"><span>{pb.taxDescription}</span><span>{formatPaise(pb.tax)}</span></div> : null}
        <div className="of-kv"><span>Total</span><span>{formatPaise(pb.total)}</span></div>
        </>)}
        {booking.membershipDiscountApplied && (
          <p className="of-soft">{booking.membershipWashUsed ? booking.totalAmount > 0 ? "The wash is paid with the Club. The rest is paid as usual." : "Paid with a Club wash." : "Club discount taken off."}</p>
        )}
      </BookingReference>}

      {cancelWaits || canDrop ? null : cancel}
    </>
  );
}

function BookingReference({compact,title,children}:{compact:boolean;title:string;children:React.ReactNode}){return compact?<Fold title={title}>{children}</Fold>:<Sec title={title}><div className="of-card of-block">{children}</div></Sec>;}
