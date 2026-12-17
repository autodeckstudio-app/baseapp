"use client";

// Office dashboard: a calm morning brief. What needs a person, what is on
// the floor, what came in. Presentational only; the page feeds it counts.
import Link from "next/link";
import { formatPaise, formatDayLong } from "../lib/format";


export function greeting(now: Date): string {
  const h = Number(now.toLocaleString("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", hour12: false }));
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

export interface DashboardViewProps {
  today: string;
  now: Date;
  revenueToday: number;
  refundsOwedText?: string | null;
  tiles: { bookings: number; delivered: number; walkins: number; staffPresent: number };
  floor: { arriving: number; working: number; ready: number; delivered: number };
  counts: { garagePrices?: number; staffRequests?: number; awaitingAnswer?: number; toCollect?: number; comingIn?: number; failedPayments: number; unpaidDelivered: number; pendingApprovals: number; staleJobs: number; pendingPayments: number; expiringMemberships: number; lowStock: number; pendingPapers: number; paymentsToReview?: number; unreadMessages?: number; queue?: Partial<OfficeQueue> };
  /** Live floor: one row per bay in use. */
  floorNow?: { bay: string; car: string; status: string }[];
  /** Every bay, busy or free, in floor order. */
  bayGrid?: { bay: string; car: string | null; status: string; garage: boolean }[] | undefined;
  /** How today's takings split by method, in paise. */
  takenSplit?: { upi: number; cash: number; other: number };
  /** Cars on the floor now, by team. */
  carsIn?: { studio: number; garage: number };
  /** The next car to hand over, e.g. "Thar". */
  readyNext?: string | null;
  /** Cars booked to come in today. */
  comingInRows?: { car: string; work: string; window: string }[];
  onOpen: (href: string) => void;
}

import type { OfficeQueue } from "../lib/office-queue-service";

type Need = { tone: "danger" | "warning"; title: string; detail: string; href: string; action: string };

export function DashboardView({ today, now, revenueToday, refundsOwedText, tiles, floor, counts, floorNow = [], bayGrid, takenSplit, carsIn, readyNext, comingInRows = [], onOpen }: DashboardViewProps) {
  const needs: Need[] = [];
  const n = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
  const add = (tone: Need["tone"], title: string, detail: string, href: string, action: string) => needs.push({ tone, title, detail, href, action });
  // Refunds owed is computed upstream (loaded bookings) and listed here, so "All clear" is never claimed while money is owed.
  if (counts.garagePrices) add("danger", "Check a garage quote", `${n(counts.garagePrices, "garage quote is", "garage quotes are")} waiting for your OK`, "/garage-prices", "Check");
  if (counts.staffRequests) add("danger", "Staff request", `${n(counts.staffRequests, "staff request is", "staff requests are")} waiting`, "/office-requests", "Answer");
  if (counts.unreadMessages) add("warning", "Customer messages", `${n(counts.unreadMessages, "customer message is", "customer messages are")} unread`, "/messages", "Read");
  if (counts.toCollect) add("warning", "Car to give back", `${n(counts.toCollect, "customer", "customers")} said no to the price`, "/bookings", "View");
  if (counts.awaitingAnswer) add("warning", "Price not answered", `${n(counts.awaitingAnswer, "customer has", "customers have")} not answered a price for 2 hours`, "/bookings", "Call");
  if (refundsOwedText) add("warning", "Refunds owed", refundsOwedText, "/bookings", "View");
  if (counts.paymentsToReview) add("danger", "Payment to check", `${n(counts.paymentsToReview, "payment needs", "payments need")} a manual check`, "/payments", "Review");
  if (counts.failedPayments) add("danger", "Payment failed", `${n(counts.failedPayments, "payment", "payments")} failed`, "/payments", "Review");
  if (counts.unpaidDelivered) add("danger", "Bill not paid", `${n(counts.unpaidDelivered, "delivered car", "delivered cars")} not paid for yet`, "/jobs", "Collect");
  if (counts.pendingApprovals) add("warning", "Extra work waiting", `${n(counts.pendingApprovals, "extra-work request is", "extra-work requests are")} waiting on the customer`, "/jobs", "View");
  if (floor.ready) add("warning", "Hand over", `${n(floor.ready, "car is", "cars are")} ready for pickup`, "/jobs", "Open");
  if (counts.staleJobs) add("warning", "Job not moving", `${n(counts.staleJobs, "job hasn't", "jobs haven't")} moved in over 48 hours`, "/jobs", "Check");
  if (counts.pendingPayments) add("warning", "Payment to confirm", `${n(counts.pendingPayments, "payment is", "payments are")} waiting for confirmation`, "/payments", "Confirm");
  if (counts.expiringMemberships) add("warning", "Club ending", `${n(counts.expiringMemberships, "membership ends", "memberships end")} within 7 days`, "/memberships", "View");
  if (counts.lowStock) add("warning", "Low stock", `${n(counts.lowStock, "item is", "items are")} at or below low-stock`, "/inventory", "Restock");
  // Customer and staff requests counted on the server (getOfficeQueue).
  const q = counts.queue ?? {};
  if (q.refundsSecondAdmin) add("danger", "Refund to approve", `${n(q.refundsSecondAdmin, "refund needs", "refunds need")} a second admin`, "/payments", "Approve");
  if (q.quoteRequests) add("danger", "Price to send", `${n(q.quoteRequests, "customer is", "customers are")} waiting for a price`, "/service-quotes", "Price");
  if (q.rescheduleRequests) add("warning", "New time asked", `${n(q.rescheduleRequests, "customer wants", "customers want")} a different time`, "/bookings", "Answer");
  if (q.pickupRequests) add("warning", "Pickup asked", `${n(q.pickupRequests, "customer wants", "customers want")} the car picked up`, "/pickups", "Plan");
  if (q.noShowsToResolve) add("warning", "Missed visit", `${n(q.noShowsToResolve, "customer did", "customers did")} not come. Keep or refund the advance`, "/bookings", "Decide");
  if (q.storeOrdersToPack) add("warning", "Order to pack", `${n(q.storeOrdersToPack, "store order is", "store orders are")} new`, "/store-orders", "Pack");
  if (q.clubPaymentsWaiting) add("warning", "Club payment", `${n(q.clubPaymentsWaiting, "club plan is", "club plans are")} waiting for payment`, "/memberships", "Open");
  if (q.listingsToApprove) add("warning", "Car to approve", `${n(q.listingsToApprove, "customer car is", "customer cars are")} waiting to go on sale`, "/cars", "Check");
  if (q.buyerInterest) add("warning", "Buyer interested", `${n(q.buyerInterest, "buyer asked", "buyers asked")} about a car for sale`, "/cars", "Call");
  if (q.lowReviewsUnanswered) add("warning", "Low rating", `${n(q.lowReviewsUnanswered, "review of 3 or less has", "reviews of 3 or less have")} no reply`, "/reviews", "Reply");
  if (q.staffDocuments) add("warning", "Staff papers", `${n(q.staffDocuments, "staff document is", "staff documents are")} waiting to be checked`, "/staff", "Check");
  if (q.protectionsToCheck) add("warning", "Protection to check", `${n(q.protectionsToCheck, "customer added a protection", "customers added protections")} like PPF or ceramic`, q.protectionVehicleIds?.[0] ? `/vehicles?vehicle=${encodeURIComponent(q.protectionVehicleIds[0])}` : "/vehicles", "Check");
  if (counts.pendingPapers) add("warning", "Papers to check", `${n(counts.pendingPapers, "document is", "documents are")} waiting for verification`, "/papers", "Review");

  const split = takenSplit ? [takenSplit.upi ? `UPI ${formatPaise(takenSplit.upi)}` : "", takenSplit.cash ? `cash ${formatPaise(takenSplit.cash)}` : "", takenSplit.other ? `other ${formatPaise(takenSplit.other)}` : ""].filter(Boolean).join(" · ") : "";
  const carsTotal = carsIn ? carsIn.studio + carsIn.garage : floor.working;
  const grid = bayGrid ?? floorNow.map((r) => ({ bay: r.bay, car: r.car, status: r.status, garage: false }));

  return (
    <div className="ax-page ax-dash2">
      <header className="ax-page-head">
        <div>
          <p className="ax-label">{formatDayLong(today)}</p>
          <h1>{greeting(now)}</h1>
        </div>
      </header>

      <div className="ax-dash2-kpis">
        <Kpi label="Taken today" value={formatPaise(revenueToday)} sub={split || "Nothing taken yet"} onClick={() => onOpen("/payments")} />
        <Kpi label="In the studio" value={carsTotal} sub={carsIn ? `${carsIn.studio} studio · ${carsIn.garage} garage` : `${tiles.walkins} walk-ins`} onClick={() => onOpen("/jobs")} />
        <Kpi label="Still coming" value={floor.arriving + comingInRows.length} sub={`${tiles.bookings} booked today`} onClick={() => onOpen("/bookings")} />
        <Kpi label="To hand over" value={floor.ready} sub={readyNext ? `Next: ${readyNext}` : `Delivered today ${tiles.delivered}`} onClick={() => onOpen("/jobs")} />
      </div>

      <div className="ax-dash2-cols">
        <section className="ax-panel ax-dash2-needs">
          <div className="ax-dash2-head">
            <span className="ax-dash2-title">Needs you</span>
            {needs.length ? <span className="ax-dash2-badge">{n(needs.length, "thing", "things")}</span> : null}
          </div>
          {needs.length === 0 ? (
            <div className="ax-allclear">
              <span className="ax-allclear-dot" aria-hidden="true" />
              <div>
                <p className="ax-title" style={{ margin: 0, fontSize: 20 }}>All clear</p>
                <p style={{ margin: "4px 0 0" }}>No failed payments, stuck jobs or waiting approvals.</p>
              </div>
            </div>
          ) : (
            <ul className="ax-dash2-list">
              {needs.map((x, i) => (
                <li key={x.title} className={`ax-dash2-need ax-dash2-need--${x.tone}`}>
                  <span className="ax-dash2-dot" aria-hidden="true" />
                  <span className="ax-dash2-text"><strong>{x.title}</strong><span>{x.detail}</span></span>
                  <Link href={x.href} className={i === 0 ? "ax-dash2-act ax-dash2-act--main" : "ax-dash2-act"}>{x.action}</Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="ax-dash2-side">
          <section className="ax-panel">
            <div className="ax-dash2-head">
              <span className="ax-dash2-title">Floor now</span>
              <Link href="/jobs" className="ax-dash2-link">Open floor</Link>
            </div>
            {grid.length ? (
              <div className="ax-dash2-bays">
                {grid.map((b) => (
                  <div key={b.bay} className={`ax-dash2-bay${b.car ? "" : " ax-dash2-bay--free"}${b.garage ? " ax-dash2-bay--garage" : ""}`}>
                    <span className="ax-dash2-bayname">{b.bay}<i aria-hidden="true" /></span>
                    <strong>{b.car ?? "Free"}</strong>
                    <span>{b.car ? b.status : ""}</span>
                  </div>
                ))}
              </div>
            ) : <p className="ax-note">No car in a bay right now.</p>}
            <p className="ax-note" style={{ margin: 0 }}>Walk-ins today {tiles.walkins} · staff in {tiles.staffPresent}</p>
          </section>

          <section className="ax-panel">
            <div className="ax-dash2-head">
              <span className="ax-dash2-title">Coming in</span>
              {counts.comingIn ? <Link href="/coming-in" className="ax-dash2-link">See all</Link> : null}
            </div>
            {comingInRows.length ? (
              <table className="ax-dash2-table">
                <thead><tr><th scope="col">Car</th><th scope="col">Work</th><th scope="col">Window</th></tr></thead>
                <tbody>{comingInRows.slice(0, 6).map((r, i) => <tr key={`${r.car}-${i}`}><td>{r.car}</td><td>{r.work}</td><td>{r.window}</td></tr>)}</tbody>
              </table>
            ) : <p className="ax-note" style={{ margin: 0 }}>No one else booked to come in today.</p>}
          </section>
        </div>
      </div>
    </div>
  );
}

function Kpi({ label, value, sub, onClick }: { label: string; value: number | string; sub: string; onClick: () => void }) {
  return (
    <button type="button" className="ax-dash2-kpi" onClick={onClick}>
      <span className="ax-dash2-kpilabel">{label}</span>
      <span className="ax-dash2-kpiv">{value}</span>
      <span className="ax-dash2-kpisub">{sub}</span>
    </button>
  );
}
