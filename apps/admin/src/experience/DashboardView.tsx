"use client";

// Office Today: the bays as they are now, one list of what needs the owner, today's money and the cars still
// to come. Presentational only; the page feeds it.
import { useState, type ReactNode } from "react";
import Link from "next/link";
import type { OfficeQueue } from "../lib/office-queue-service";
import { floorHeadline, type Arrival, type BayGroup } from "../lib/office-today";
import { formatDayLong, formatPaise } from "../lib/format";
import { CarListPanel } from "./CarListPanel";
import { CarPic, Note, Row, Rows, Sec } from "./office-kit";

export interface DashboardViewProps {
  today: string;
  /** Anything that could not load, said before the lists so an empty list is never misread. */
  notice?: ReactNode;
  /** Something was settled here: count what waits again. */
  onChanged?: () => void;
  revenueToday: number;
  /** How today's takings split by method, in paise. */
  takenSplit?: { upi: number; cash: number; other: number };
  refundsOwedText?: string | null;
  tiles: { bookings: number; delivered: number; walkins: number; staffPresent: number };
  /** Cars finished and waiting to be handed over. */
  ready: number;
  floor: { groups: BayGroup[]; late: number; here: number };
  arrivals?: Arrival[];
  /** What the one garage quote is for, when only one waits. */
  garageQuote?: string | undefined;
  counts: { garagePrices?: number; notStarted?: number; staffRequests?: number; awaitingAnswer?: number; toCollect?: number; failedPayments: number; unpaidDelivered: number; toCollectPaise?: number; pendingApprovals: number; staleJobs: number; pendingPayments: number; expiringMemberships: number; lowStock: number; pendingPapers: number; paymentsToReview?: number; unreadMessages?: number; queue?: Partial<OfficeQueue> };
}

/** No href: it opens in the side panel here. */
type Need = { tone: "danger" | "warning"; title: string; detail: string; href: string; action: string };
const n = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/** Everything waiting on the owner, urgent first. */
export function needsYou({ counts, ready, refundsOwedText, garageQuote }: Pick<DashboardViewProps, "counts" | "ready" | "refundsOwedText" | "garageQuote">): Need[] {
  const needs: Need[] = [];
  const add = (tone: Need["tone"], title: string, detail: string, href: string, action: string) => needs.push({ tone, title, detail, href, action });
  // Refunds owed is computed upstream (loaded bookings) and listed here, so "All clear" is never claimed while money is owed.
  if (counts.garagePrices) add("danger", "Check a garage quote", counts.garagePrices === 1 && garageQuote ? garageQuote : `${n(counts.garagePrices, "garage quote is", "garage quotes are")} waiting for your OK`, "/garage-prices", "Check");
  if (counts.staffRequests) add("danger", "Staff request", `${n(counts.staffRequests, "staff request is", "staff requests are")} waiting`, "/office-requests", "Answer");
  if (counts.notStarted) add("danger", "Car at the door", `${n(counts.notStarted, "car is", "cars are")} here with no work saved`, "/jobs", "See");
  if (counts.unreadMessages) add("warning", "Customer messages", `${n(counts.unreadMessages, "customer message is", "customer messages are")} unread`, "/customers?show=wrote", "Read");
  if (counts.toCollect) add("warning", "Car to give back", `${n(counts.toCollect, "customer", "customers")} said no to the price`, "/bookings", "View");
  if (counts.awaitingAnswer) add("warning", "Price not answered", `${n(counts.awaitingAnswer, "customer has", "customers have")} not answered a price for 2 hours`, "/garage-prices?show=answer", "Call");
  if (refundsOwedText) add("warning", "Refunds owed", refundsOwedText, "/bookings", "View");
  if (counts.paymentsToReview) add("danger", "Payment to check", `${n(counts.paymentsToReview, "payment needs", "payments need")} a manual check`, "/payments?show=refunds", "Review");
  if (counts.failedPayments) add("danger", "Payment failed", `${n(counts.failedPayments, "payment", "payments")} failed`, "/payments?show=check", "Review");
  if (counts.unpaidDelivered) add("danger", counts.toCollectPaise ? `${formatPaise(counts.toCollectPaise)} to collect` : "Money to collect", `${n(counts.unpaidDelivered, "car", "cars")} went home without paying`, "/payments?show=collect", "Collect");
  if (counts.pendingApprovals) add("warning", "Extra work waiting", `${n(counts.pendingApprovals, "extra-work request is", "extra-work requests are")} waiting on the customer`, "/jobs", "View");
  if (ready) add("warning", "Hand over", `${n(ready, "car is", "cars are")} ready for pickup`, "/jobs", "Open");
  if (counts.staleJobs) add("warning", "Job not moving", `${n(counts.staleJobs, "job hasn't", "jobs haven't")} moved in over 48 hours`, "/jobs", "Check");
  if (counts.pendingPayments) add("warning", "Payment to confirm", `${n(counts.pendingPayments, "payment is", "payments are")} waiting for confirmation`, "/payments?show=check", "Confirm");
  if (counts.expiringMemberships) add("warning", "Club ending", `${n(counts.expiringMemberships, "membership ends", "memberships end")} within 7 days`, "/offers?show=club", "View");
  if (counts.lowStock) add("warning", "Low stock", `${n(counts.lowStock, "item is", "items are")} running low`, "/store?show=workshop", "Restock");
  // Customer and staff requests counted on the server (getOfficeQueue).
  const q = counts.queue ?? {};
  if (q.waitingForTime) add("warning", "New time needed", `${n(q.waitingForTime, "customer", "customers")} did not come. The booking is kept`, "/bookings", "See");
  if (q.refundsSecondAdmin) add("danger", "Refund to confirm", `${n(q.refundsSecondAdmin, "refund needs", "refunds need")} your confirmation`, "/payments?show=refunds", "Confirm");
  if (q.quoteRequests) add("danger", "Price to send", `${n(q.quoteRequests, "customer is", "customers are")} waiting for a price`, "/garage-prices", "Price");
  if (q.quotesToBook) add("warning", "Said yes, no time yet", `${n(q.quotesToBook, "customer", "customers")} agreed a price and did not book`, "/garage-prices?show=yes", "Book");
  if (q.visitPricesToWrite) add("danger", "Price a visit", `${n(q.visitPricesToWrite, "car is", "cars are")} here for several services`, "/jobs", "Price");
  if (q.visitPricesUnanswered) add("warning", "Visit price not answered", `${n(q.visitPricesUnanswered, "customer has", "customers have")} not said yes or no`, "/jobs", "Call");
  if (q.rescheduleRequests) add("warning", "New time asked", `${n(q.rescheduleRequests, "customer wants", "customers want")} a different time`, "/bookings", "Answer");
  if (q.pickupRequests) add("warning", "Pickup asked", `${n(q.pickupRequests, "customer wants", "customers want")} the car picked up`, "/pickups", "Plan");
  if (q.noShowsToResolve) add("warning", "Missed visit", `${n(q.noShowsToResolve, "customer did", "customers did")} not come and had paid. Decide the refund`, "/bookings", "Decide");
  if (q.staffAsks) add("warning", "Team is asking", `${n(q.staffAsks, "answer is", "answers are")} needed on time off or extra time`, "/staff", "Answer");
  if (q.storeOrdersToPack) add("warning", "Order to pack", `${n(q.storeOrdersToPack, "store order is", "store orders are")} new`, "/store?show=orders", "Pack");
  if (q.clubPaymentsWaiting) add("warning", "Club payment", `${n(q.clubPaymentsWaiting, "club plan is", "club plans are")} waiting for payment`, "/offers?show=club", "Open");
  if (q.listingsToApprove) add("warning", "Car to approve", `${n(q.listingsToApprove, "customer car is", "customer cars are")} waiting to go on sale`, "/cars", "Check");
  if (q.buyerInterest) add("warning", "Buyer interested", `${n(q.buyerInterest, "buyer asked", "buyers asked")} about a car for sale`, "/cars", "Call");
  if (q.lowReviewsUnanswered) add("warning", "Low rating", `${n(q.lowReviewsUnanswered, "review of 3 or less has", "reviews of 3 or less have")} no reply`, "/reviews", "Reply");
  if (q.protectionsToCheck) add("warning", "Protection to check", `${n(q.protectionsToCheck, "customer added a protection", "customers added protections")} like PPF or ceramic`, q.protectionVehicleIds?.[0] ? `/vehicles?vehicle=${encodeURIComponent(q.protectionVehicleIds[0])}` : "/vehicles", "Check");
  if (q.accountsLeaving) add("warning", "Leaving AutoDeck", `${n(q.accountsLeaving, "customer asked", "customers asked")} to delete the account. They can change their mind for 7 days`, q.accountsLeavingIds?.[0] ? `/customers/${encodeURIComponent(q.accountsLeavingIds[0])}` : "/customers", "Call");
  if (q.carsToList) add("warning", "New cars to add", `${n(q.carsToList, "car or colour was", "cars or colours were")} typed by hand`, "", "Check");
  if (counts.pendingPapers) add("warning", "Papers to check", `${n(counts.pendingPapers, "document is", "documents are")} waiting`, "/papers", "Review");
  return [...needs.filter((x) => x.tone === "danger"), ...needs.filter((x) => x.tone === "warning")];
}

export function DashboardView({ today, revenueToday, takenSplit, tiles, floor, arrivals = [], notice, onChanged, ...waiting }: DashboardViewProps) {
  const [carList, setCarList] = useState(false);
  const needs = needsYou(waiting);
  const ways = takenSplit ? ([["UPI", takenSplit.upi], ["Cash", takenSplit.cash], ["Bank", takenSplit.other]] as const).filter(([, paise]) => paise > 0) : [];
  const facts = [n(tiles.bookings, "booking", "bookings"), tiles.walkins ? n(tiles.walkins, "walk-in", "walk-ins") : "", tiles.delivered ? `${tiles.delivered} handed over` : "", tiles.staffPresent ? `${tiles.staffPresent} staff in` : ""].filter(Boolean);
  return (
    <div className="of-today">
      <section className="of-band" aria-label="The studio now">
        <header><h1>{floorHeadline(floor.late, floor.here)}</h1><p>{formatDayLong(today)}</p></header>
        {floor.groups.length ? (
          <div className="of-floor" tabIndex={0} role="group" aria-label="Bays">
            {floor.groups.map((g) => (
              <div key={g.key} className="of-floor-group" style={{ flexGrow: g.spots.length }}>
                <h2>{g.label}</h2>
                <div>
                  {g.spots.map((s) => s.car ? (
                    <Link key={s.key} href={`/jobs/${s.car.id}`} className="of-bay" title={s.name || undefined}>
                      <CarPic look={s.car.look} view="top" />
                      <b>{s.car.name}</b><span data-late={s.car.late || undefined}>{s.car.note}</span>
                      <u aria-hidden="true"><i style={{ transform: `scaleX(${s.car.progress})` }} /></u>
                    </Link>
                  ) : <div key={s.key} className="of-bay of-bay--free"><b>Free</b><span>{s.name}</span></div>)}
                </div>
              </div>
            ))}
          </div>
        ) : null}
        <p className="of-facts">{facts.map((f) => <span key={f}>{f}</span>)}</p>
      </section>

      {notice}
      <CarListPanel open={carList} onClose={() => { setCarList(false); onChanged?.(); }} />
      <div className="of-cols">
        <Sec title="Needs you">
          {needs.length ? (
            <Rows>{needs.map((x) => <Row key={x.title} {...(x.href ? { href: x.href } : { onPress: () => setCarList(true) })} title={x.title} sub={x.detail} end={x.action} tone="go" />)}</Rows>
          ) : <Note title="Nothing needs you">New questions show up here.</Note>}
        </Sec>
        <div className="of-stack">
          <Sec title="Money today" end={<Link href="/payments?close=1">Close the day</Link>}>
            <Link href="/payments" className="of-card of-taken" aria-label={`${formatPaise(revenueToday)} taken today. Open payments`}>
              <strong>{formatPaise(revenueToday)}</strong><small>{revenueToday ? "taken so far" : "Nothing taken yet"}</small>
              {ways.map(([label, paise]) => <span key={label} className="of-way"><b>{label}</b><b>{formatPaise(paise)}</b><u aria-hidden="true"><i style={{ transform: `scaleX(${revenueToday ? paise / revenueToday : 0})` }} /></u></span>)}
            </Link>
          </Sec>
          <Sec title="Coming in" end={<Link href="/bookings">All bookings</Link>}>
            {arrivals.length ? (
              <Rows>{arrivals.slice(0, 6).map((a) => <Row key={a.key} href={a.href} pic={<CarPic look={a.look} />} title={a.car} sub={a.work} end={a.when} tone="plain" />)}</Rows>
            ) : <Note title="No more cars today" />}
          </Sec>
        </div>
      </div>
    </div>
  );
}
