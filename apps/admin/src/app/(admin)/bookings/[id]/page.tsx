"use client";
import{VisitFeedback}from"../../../../components/VisitFeedback";
import { carLook, customerKind, membershipCoveredLabel, onTheApp } from "@autodeck/core";

import { goBackOrTo, replaceWithoutCounting } from "../../../../lib/go-back";
import { useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { bookingCode, isBookingMissed, needsNewTime, noTimeYet, type Booking, type ServiceJob, type Payment, type Invoice, type ApprovalRequest, type Customer, type Vehicle, type Service } from "@autodeck/core";
import { useAdminAuth } from "../../../../lib/auth-context";
import {
  listenToBooking,
  listenToJobForBooking,
  listenToApprovalsForJob,
  listenToPaymentForJob,
  listenToInvoiceForJob,
  getCustomer,
  getVehicle,
  getService,
} from "../../../../lib/bookings-service";
import { getStudioConfig } from "../../../../lib/studio-service";
import Link from "next/link";
import { ExtraWork } from "../../../../components/ExtraWork";
import { CarPic, Head, Note, Reach, Row, Rows } from "../../../../experience/office-kit";
import { TellHere } from "../../../../experience/tell-customer";
import { BookingPanels } from "../../../../components/BookingPanels";
import { formatPaise, formatPlate, formatDayLong, formatTime } from "../../../../lib/format";
import { orderWord, waitsForPrice } from "../../../../experience/booking-needs";
import { CUSTOMER_ASKED } from "../../../../lib/office-money";
import { statusLabel } from "../../../../lib/status-label";

export default function BookingDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { claims } = useAdminAuth();

  const [attempt,setAttempt] = useState(0);
  const [bayName,setBayName] = useState("");
  const [booking, setBooking] = useState<Booking | null | undefined>(undefined);
  const [job, setJob] = useState<ServiceJob | null>(null);
  const [approvals, setApprovals] = useState<ApprovalRequest[]>([]);
  const [payment, setPayment] = useState<Payment | null | undefined>(undefined); // undefined = not loaded yet
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [vehicle, setVehicle] = useState<Vehicle | null>(null);
  const [service, setService] = useState<Service | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    setError(null);
    if (!id) {setBooking(null);return undefined;}
    return listenToBooking(id, value=>{setBooking(value);setError(null);}, (err) => setError(err.message));
  }, [id,attempt]);

  useEffect(() => {
    if (!booking || !claims) return undefined;
    return listenToJobForBooking(booking.id, claims.tenantId, setJob, (err) => setError(err.message));
  }, [booking?.id, claims,attempt]);

  useEffect(() => {
    if (!job || !claims) return undefined;
    const unsubApprovals = listenToApprovalsForJob(job.id, claims.tenantId, setApprovals, (err) => setError(err.message));
    const unsubPayment = listenToPaymentForJob(job.id, claims.tenantId, setPayment, (err) => setError(err.message));
    const unsubInvoice = listenToInvoiceForJob(job.id, claims.tenantId, setInvoice, (err) => setError(err.message));
    return () => {
      unsubApprovals();
      unsubPayment();
      unsubInvoice();
    };
  }, [job?.id, claims,attempt]);

  useEffect(() => {
    if (!booking) return;
    void getCustomer(booking.customerId).then(setCustomer).catch(()=>setCustomer(null));
    void getVehicle(booking.vehicleId).then(setVehicle).catch(()=>setVehicle(null));
    void getService(booking.serviceId).then(setService).catch(()=>setService(null));
  }, [booking]);

  useEffect(()=>{
    if(!booking) return;
    setBayName("");
    void getStudioConfig(booking.studioId).then(c=>setBayName(c?.bays.find(b=>b.id===booking.bayId)?.name??"")).catch(()=>setBayName(""));
  },[booking?.studioId,booking?.bayId,attempt]);

  const redirected = useRef(false); // the redirect (and its page-count adjustment) happens once, even if job snapshots repeat
  // One detail page per visit: once the car is checked in, the Job page shows the booking too.
  useEffect(() => {
    // Redirect only once the car is at the studio (checked in or later):
    // pre-arrival bookings and cancelled no-shows keep this page, where
    // contact, quotes, reschedules and the no-show review live.
    const LIVE_STATUSES = ["STANDBY", "VEHICLE_RECEIVED", "IN_PROGRESS", "QUALITY_CHECK", "READY_FOR_DELIVERY", "DELIVERED"];
    if (job && LIVE_STATUSES.includes(job.status) && !redirected.current) { redirected.current = true; replaceWithoutCounting(router, `/jobs/${job.id}`); }
  }, [job, router]);

  if (error) return <div className="of-page" role="alert"><Note title="This booking could not load">{error}</Note><button type="button" className="of-more" onClick={()=>setAttempt(n=>n+1)}>Try again</button></div>;
  if (booking === undefined) return <p className="of-soft" role="status">Loading</p>;
  if (booking === null) return <Note title="Booking not found">It may have been removed, or the link is wrong.</Note>;

  const car = vehicle ? `${vehicle.make} ${vehicle.model}` : "Car";
  const pay = membershipCoveredLabel(booking) ?? (booking.paymentStatus === "partial" && (booking.refundedPaise ?? 0) > 0 ? "Part refunded" : statusLabel(booking.paymentStatus));
  const fees = booking as { missedAt?: string; noShowResolution?: string; noShowChargePaise?: number | null };
  const by = booking.cancelledBy === "admin" ? (booking.cancellationReason === CUSTOMER_ASKED ? ", the customer asked" : " by the studio") : booking.cancelledBy === "system" ? ". They did not arrive" : " by the customer";
  const feeWord = booking.cancellationFeeStatus === "due" || !booking.cancellationFeeStatus ? "to collect or waive" : booking.cancellationFeeStatus === "withheld" ? "taken from the refund" : booking.cancellationFeeStatus === "collected" ? "collected" : "waived";

  return (
    <div className="of-page">
      <Head title={car} sub={[vehicle?.registrationNumber ? formatPlate(vehicle.registrationNumber) : "", bookingCode(booking.id)].filter(Boolean).join(", ")} onBack={() => goBackOrTo(router, "/bookings")}>
        {job ? <Link className="of-go of-go--small" href={`/jobs/${job.id}`}>Open the visit</Link> : null}
      </Head>
      {booking.status === "CANCELLED" ? (
        <Note title={fees.noShowResolution || fees.missedAt ? "Cancelled. They did not arrive" : `Cancelled${by}`}>
          {fees.noShowResolution ? fees.noShowResolution === "waive" ? "Everything was refunded." : `Cancellation charge ${formatPaise(fees.noShowChargePaise ?? 0)}.` : booking.cancellationFeePaise ? `Cancellation charge ${formatPaise(booking.cancellationFeePaise)}, ${feeWord}.` : fees.missedAt ? "The car was not here by closing time." : "No cancellation fee."}
        </Note>
      ) : null}
      <div className="of-cols of-cols--flat">
        <div className="of-stack">
          <div className="of-facts-row">
            <div className="of-card"><b>{orderWord(booking) ?? (isBookingMissed(booking) ? "Missed" : needsNewTime(booking) ? "Needs a new time" : statusLabel(booking.status))}</b><small>{noTimeYet(booking) ? "No time picked yet" : `${formatDayLong(booking.scheduledDate)}, ${formatTime(booking.scheduledAt)}`}</small></div>
            <div className="of-card"><b>{waitsForPrice(booking) ? "No price yet" : formatPaise(booking.totalAmount)}</b><small>{waitsForPrice(booking) ? "They are waiting" : booking.checkOf && !booking.totalAmount ? "Free check" : pay}</small></div>
          </div>
          {booking.id===id&&booking.tenantId===claims?.tenantId&&booking.status==='COMPLETED'?<VisitFeedback target={{bookingId:booking.id}}/>:null}
          <BookingPanels booking={booking} job={job} service={service} bayName={bayName} onError={setError} />
          {approvals.length > 0 ? <ExtraWork approvals={approvals} /> : null}
        </div>
        <div className="of-stack">
          <div className="of-stand"><CarPic look={carLook(vehicle)} view="three" /></div>
          <Reach phone={customer?.phone} name={customer?.name ?? "the customer"} />
          <TellHere about={[booking.id, job?.id]} onApp={customer ? onTheApp(customer) : undefined} />
          {booking.order && booking.status === "CONFIRMED" && booking.order.step !== "booked" ? <Rows><Row href={`/orders?order=${encodeURIComponent(booking.id)}`} title="Order" sub={booking.order.items.map((i) => i.name).join(", ")} end="Open" /></Rows> : null}
          <Rows>
            <Row href={`/customers/${booking.customerId}`} title={customer?.name ?? "Customer"} sub={customer ? customerKind(customer) : "Calls, visits, bills"} end="Open" />
            {booking.notes?.trim() ? <Row title="Note" sub={booking.notes.trim()} /> : null}
            <Row title="Car size" end={statusLabel(booking.vehicleCategory)} tone="plain" />
            {booking.checkOf && !booking.totalAmount ? null : payment === undefined && job ? <Row title="Payment" end="Loading payment" tone="plain" /> : payment ? <Row title="Payment" sub={statusLabel(payment.method)} end={statusLabel(payment.status)} tone="plain" /> : <Row title="Payment" end={membershipCoveredLabel(booking) ?? (booking.paymentStatus === "partial" ? "Part paid" : "No payment started yet")} tone="plain" />}
            {invoice ? <Row href={`/invoices/${invoice.id}`} title="Bill" sub={invoice.invoiceNumber ?? statusLabel(invoice.status)} end="Open" /> : null}
          </Rows>
          {job ? null : <p className="of-soft">The visit opens when the car is checked in.</p>}
        </div>
      </div>
    </div>
  );
}
