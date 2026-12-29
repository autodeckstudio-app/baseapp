"use client";

// Office Today: the bays as they are now, one list of what needs the owner, today's money and the cars still
// to come. Presentational only; the page feeds it.
import { useState, type ReactNode } from "react";
import Link from "next/link";
import type { OfficeQueue } from "../lib/office-queue-service";
import { floorHeadline, type Arrival, type BayGroup } from "../lib/office-today";
import { formatDayLong, formatPaise } from "../lib/format";
import { TellPanel } from "./tell-customer";
import { CarListPanel } from "./CarListPanel";
import { TidyPanel } from "./TidyPanel";
import { CarPic, Fold, Note, Row, Rows, Sec } from "./office-kit";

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
  counts: { garagePrices?: number; notStarted?: number; staffRequests?: number; awaitingAnswer?: number; toCollect?: number; failedPayments: number; /** UPI the customer says they sent. An online link nobody paid yet is not one. */ paymentsToConfirm?: number; /** Cancelled paid bookings whose refund waits for a yes. */ cancelledRefunds?: number; /** Saved twice, or a deletion that failed. */ profilesToCheck?: number; unpaidDelivered: number; toCollectPaise?: number; pendingApprovals: number; staleJobs: number; expiringMemberships: number; lowStock: number; paymentsToReview?: number; unreadMessages?: number; queue?: Partial<OfficeQueue> };
}

/** `now` is urgent and drawn as a button. No href: it opens in the side panel here. */
/** A row opens a page, or a side panel here. */
type Need = { title: string; sub?: string; href?: string; panel?: "cars" | "tell" | "tidy"; action: string; now?: boolean };
export type NeedGroup = { name: string; needs: Need[] };
const n = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
type Waiting = Pick<DashboardViewProps, "counts" | "ready" | "refundsOwedText" | "garageQuote">;

/** What the owner has to do, by the part of the studio it belongs to. A part with nothing to do is left out. */
export function needsYou({ counts: c, ready, refundsOwedText, garageQuote }: Waiting): NeedGroup[] {
  const q = c.queue ?? {};
  const group = (name: string, rows: (Need | false | 0 | null | undefined | "")[]): NeedGroup => ({ name, needs: rows.filter((x): x is Need => !!x).sort((x, y) => Number(!!y.now) - Number(!!x.now)) });
  return [
    group("Cars", [
      !!c.notStarted && { title: `${n(c.notStarted, "car", "cars")} here, work not started`, href: "/jobs", action: "See", now: true },
      !!ready && { title: `${n(ready, "car", "cars")} ready to hand over`, href: "/jobs", action: "Open" },
      !!c.toCollect && { title: `${n(c.toCollect, "car", "cars")} to give back`, sub: "They said no to the price", href: "/bookings", action: "See" },
      !!c.staleJobs && { title: `${n(c.staleJobs, "car has", "cars have")} not moved for 2 days`, href: "/jobs", action: "Check" },
      !!q.pickupRequests && { title: `${n(q.pickupRequests, "pickup", "pickups")} to plan`, href: "/pickups", action: "Plan" },
    ]),
    group("Prices", [
      !!q.quoteRequests && { title: `${n(q.quoteRequests, "price", "prices")} to send`, href: "/garage-prices", action: "Price", now: true },
      !!c.garagePrices && { title: `${n(c.garagePrices, "garage price", "garage prices")} to check`, ...(c.garagePrices === 1 && garageQuote ? { sub: garageQuote } : {}), href: "/garage-prices", action: "Check", now: true },
      !!q.visitPricesToWrite && { title: `${n(q.visitPricesToWrite, "visit", "visits")} to price`, sub: "Several services, car is here", href: "/jobs", action: "Price", now: true },
    ]),
    group("Bookings", [
      !!q.rescheduleRequests && { title: `${n(q.rescheduleRequests, "customer wants", "customers want")} a new time`, href: "/bookings", action: "Answer" },
      !!q.noShowsToResolve && { title: `${n(q.noShowsToResolve, "missed visit", "missed visits")}, already paid`, href: "/bookings", action: "Decide" },
    ]),
    group("Money", [
      !!c.unpaidDelivered && { title: c.toCollectPaise ? `${formatPaise(c.toCollectPaise)} to collect` : `${n(c.unpaidDelivered, "car", "cars")} to collect for`, sub: `${n(c.unpaidDelivered, "car", "cars")} went home unpaid`, href: "/payments?show=collect", action: "Collect", now: true },
      !!c.paymentsToConfirm && { title: `${n(c.paymentsToConfirm, "UPI payment", "UPI payments")} to confirm`, href: "/payments?show=check", action: "Confirm", now: true },
      !!(q.serviceRefunds || c.cancelledRefunds) && { title: `${n((q.serviceRefunds ?? 0) + (c.cancelledRefunds ?? 0), "refund", "refunds")} to approve`, sub: c.cancelledRefunds ? "A paid booking was cancelled" : "A service was taken off", href: "/bookings", action: "Approve", now: true },
      !!q.refundsSecondAdmin && { title: `${n(q.refundsSecondAdmin, "refund", "refunds")} to confirm`, href: "/payments?show=refunds", action: "Confirm", now: true },
      // Worked out upstream from the bookings that are loaded, so "Nothing needs you" is never said while money is owed.
      !!refundsOwedText && { title: "Refund to give", sub: refundsOwedText, href: "/bookings", action: "See" },
      !!c.paymentsToReview && { title: `${n(c.paymentsToReview, "payment", "payments")} to check`, href: "/payments", action: "Check" },
      !!c.failedPayments && { title: `${n(c.failedPayments, "payment", "payments")} did not go through`, href: "/payments?show=check", action: "See" },
    ]),
    group("Customers", [
      !!q.customersToTell && { title: `${n(q.customersToTell, "customer", "customers")} to tell`, sub: "They do not have the app", panel: "tell", action: "Tell", now: true },
      !!c.unreadMessages && { title: n(c.unreadMessages, "new message", "new messages"), href: "/customers?show=wrote", action: "Read", now: true },
      !!q.lowReviewsUnanswered && { title: `${n(q.lowReviewsUnanswered, "low rating", "low ratings")} to answer`, href: "/reviews", action: "Reply" },
      !!q.accountsLeaving && { title: `${n(q.accountsLeaving, "customer is", "customers are")} leaving`, sub: "They can change their mind for 7 days", href: q.accountsLeavingIds?.[0] ? `/customers/${encodeURIComponent(q.accountsLeavingIds[0])}` : "/customers", action: "Call" },
      !!q.buyerInterest && { title: n(q.buyerInterest, "buyer to call", "buyers to call"), href: "/cars", action: "Call" },
      !!q.listingsToApprove && { title: `${n(q.listingsToApprove, "car", "cars")} to approve for sale`, href: "/cars", action: "Check" },
      !!q.listingsOver && { title: `${n(q.listingsOver, "car", "cars")} for sale, time over`, sub: "Buyers no longer see them", href: "/cars", action: "Check" },
      !!q.pendingPapers && { title: `${n(q.pendingPapers, "paper", "papers")} to check`, href: "/papers", action: "Check" },
      !!q.protectionsToCheck && { title: `${n(q.protectionsToCheck, "film or coating", "films or coatings")} to check`, sub: "Added by the customer", href: q.protectionVehicleIds?.[0] ? `/vehicles?vehicle=${encodeURIComponent(q.protectionVehicleIds[0])}` : "/vehicles", action: "Check" },
      !!q.savedTwice && { title: `${n(q.savedTwice, "customer", "customers")} saved twice`, sub: "Same email or mobile", href: "/customers", action: "Check" },
      !!c.profilesToCheck && { title: `${n(c.profilesToCheck, "account", "accounts")} not deleted`, sub: "It is tried again every night", href: "/customers", action: "Check" },
    ]),
    group("Team and stock", [
      !!c.staffRequests && { title: `${n(c.staffRequests, "request", "requests")} from the team`, href: "/office-requests", action: "Answer", now: true },
      !!q.staffAsks && { title: `${n(q.staffAsks, "ask", "asks")} for time off or extra time`, href: "/staff", action: "Answer" },
      !!q.storeOrdersToPack && { title: `${n(q.storeOrdersToPack, "order", "orders")} to pack`, href: "/store?show=orders", action: "Pack" },
      !!q.ordersToDo && { title: `${n(q.ordersToDo, "order", "orders")} for you`, sub: "To order, late or not available", href: "/orders", action: "Order", now: true },
      !!q.stockLow && { title: `${n(q.stockLow, "product", "products")} running low`, sub: "Film and coatings", href: "/orders?show=stock", action: "Restock" },
      !!c.lowStock && { title: `${n(c.lowStock, "item", "items")} running low`, href: "/store?show=workshop", action: "Restock" },
      !!q.carsToList && { title: `${n(q.carsToList, "new car name", "new car names")} to add`, panel: "cars", action: "Check" },
    ]),
  ].filter((g) => g.needs.length > 0);
}

/** The next step is the customer's. Kept apart and closed, so it never looks like work for the owner. */
export function withCustomers({ counts: c }: Waiting): Need[] {
  const q = c.queue ?? {};
  const rows: (Need | false)[] = [
    !!c.awaitingAnswer && { title: `${n(c.awaitingAnswer, "price", "prices")} not answered`, href: "/garage-prices?show=answer", action: "Call" },
    !!q.visitPricesUnanswered && { title: `${n(q.visitPricesUnanswered, "visit price", "visit prices")} not answered`, href: "/jobs", action: "Call" },
    !!q.quotesToBook && { title: `${n(q.quotesToBook, "customer", "customers")} said yes, no time picked`, href: "/garage-prices?show=yes", action: "Call" },
    !!c.pendingApprovals && { title: `${n(c.pendingApprovals, "extra work", "extra works")} not answered`, href: "/jobs", action: "See" },
    !!q.ordersHere && { title: `${n(q.ordersHere, "product is", "products are")} here, no time picked`, href: "/orders?show=here", action: "Call" },
    !!q.waitingForTime && { title: `${n(q.waitingForTime, "missed booking", "missed bookings")}, no new time yet`, href: "/bookings", action: "See" },
    !!q.clubPaymentsWaiting && { title: `${n(q.clubPaymentsWaiting, "Club plan", "Club plans")} not paid yet`, href: "/offers?show=club", action: "See" },
    !!c.expiringMemberships && { title: `${n(c.expiringMemberships, "Club plan ends", "Club plans end")} this week`, href: "/offers?show=club", action: "See" },
  ];
  return rows.filter((x): x is Need => !!x);
}

export function DashboardView({ today, revenueToday, takenSplit, tiles, floor, arrivals = [], notice, onChanged, ...waiting }: DashboardViewProps) {
  const [panel, setPanel] = useState<Need["panel"]>();
  const groups = needsYou(waiting), theirs = withCustomers(waiting);
  const old = waiting.counts.queue ?? {}, canClear = !!(old.buyerInterest || old.listingsToApprove || old.listingsOver || old.pendingPapers || old.protectionsToCheck);
  const row = (x: Need) => <Row key={x.title} {...(x.href ? { href: x.href } : { onPress: () => setPanel(x.panel) })} title={x.title} {...(x.sub ? { sub: x.sub } : {})} end={x.action} tone={x.now ? "go" : "act"} />;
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
      <CarListPanel open={panel === "cars"} onClose={() => { setPanel(undefined); onChanged?.(); }} />
      <TellPanel open={panel === "tell"} onClose={() => { setPanel(undefined); onChanged?.(); }} />
      <TidyPanel open={panel === "tidy"} onClose={() => { setPanel(undefined); onChanged?.(); }} />
      <div className="of-cols">
        <Sec title="Needs you" end={canClear ? <button type="button" className="of-link" onClick={() => setPanel("tidy")}>Clear old ones</button> : undefined}><div className="of-stack of-stack--close">
          {groups.length ? (
            <div className="of-card of-rows of-needs">{groups.map((g) => <div key={g.name} role="group" aria-label={g.name}><h3>{g.name}</h3>{g.needs.map(row)}</div>)}</div>
          ) : <Note title="Nothing needs you">New things show up here.</Note>}
          {theirs.length ? <Fold title={`Waiting for customers, ${theirs.length}`}><Rows>{theirs.map(row)}</Rows></Fold> : null}
        </div></Sec>
        <div className="of-stack">
          <Sec title="Money today" end={<Link href="/payments?close=1">Close the day</Link>}>
            <Link href="/payments" className="of-card of-taken" aria-label={`${formatPaise(revenueToday)} taken today. Open payments`}>
              <strong>{formatPaise(revenueToday)}</strong><small>{revenueToday ? "taken so far" : "Nothing taken yet"}</small>
              {ways.map(([label, paise]) => <span key={label} className="of-way"><b>{label}</b><b>{formatPaise(paise)}</b><u aria-hidden="true"><i style={{ transform: `scaleX(${revenueToday ? paise / revenueToday : 0})` }} /></u></span>)}
            </Link>
          </Sec>
          <Sec title="Coming in" end={<Link href="/bookings">All bookings</Link>}>
            {arrivals.length ? (
              <Rows>{arrivals.slice(0, 6).map((a) => <Row key={a.key} href={a.href} pic={<CarPic look={a.look} />} title={a.car} sub={a.late ? "Its bay is still busy" : a.work} end={a.when} tone={a.late ? "late" : "plain"} />)}</Rows>
            ) : <Note title="No more cars today" />}
          </Sec>
        </div>
      </div>
    </div>
  );
}
