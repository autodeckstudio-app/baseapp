"use client";

// Money: today in one list, with a panel for each line. Month and Bills are the other two sides of the switch.
import { useState, type ReactNode } from "react";
import Link from "next/link";
import type { Payment, ServiceJob, ToCollectEntry } from "@autodeck/core";
import { collectMessage, isWaiting, MONEY_FILTERS, needsConfirm, paidFor, waitingWords, wasReturned, type HeldForOrders, type MoneyFilter, type MoneyRow } from "../lib/office-money";
import { workName } from "../lib/office-board";
import { formatDate, formatDateTime, formatPaise } from "../lib/format";
import { methodLabel, statusLabel } from "../lib/status-label";
import { Chips } from "./floor-view";
import { Note, Reach, Row, Rows, Sec, Way } from "./office-kit";
import { SidePanel } from "./SidePanel";
import { Said, useSaving } from "./use-saving";

const EMPTY: Record<MoneyFilter, [string, string]> = {
  all: ["Nothing yet today", "Payments and spending show up here."],
  collect: ["Everyone has paid", "Cars that go home unpaid show up here."],
  check: ["Nothing to check", "Payments that need your eye show up here."],
  out: ["Nothing spent this month", "Add what you spend."],
  refunds: ["No money given back", ""],
};

export function MoneySwitch({ at }: { at: "today" | "month" | "bills" }) {
  const go = (key: typeof at, href: string, label: string) => <Link href={href} aria-current={at === key ? "page" : undefined}>{label}</Link>;
  return <nav className="of-seg" aria-label="Money">{go("today", "/payments", "Today")}{go("month", "/reports", "Month")}{go("bills", "/invoices", "Bills")}</nav>;
}

export function MoneyView(p: { rows: MoneyRow[] | null; error: boolean; filter: MoneyFilter; onFilter: (f: MoneyFilter) => void; search: string; onSearch: (q: string) => void; notices?: ReactNode; refunds?: ReactNode; taken: number; due: number | null; spent: number; held?: HeldForOrders | null; onOpen: (o: MoneyRow["open"]) => void; onAdd: () => void; onClose: () => void; onMore?: (() => void) | undefined }) {
  const most = Math.max(p.taken, p.due ?? 0, p.spent, 1);
  const [head, line] = p.search.trim() ? ["Nothing found", "Try fewer letters."] : EMPTY[p.filter];
  return (
    <div className="of-page">
      <h1 className="of-only-read">Money today</h1>
      <div className="of-tools-row"><MoneySwitch at="today" /></div>
      <div className="of-tools-row">
        <Chips label="Show" value={p.filter} options={MONEY_FILTERS} onPick={p.onFilter} />
        <input className="of-field" type="search" aria-label="Find a payment by name, car or bill" placeholder="Name, car or bill" value={p.search} onChange={(e) => p.onSearch(e.target.value)} />
      </div>
      <div className="of-cols of-cols--flat">
        <div className="of-stack">
          {p.notices}{p.refunds}
          {p.error ? <Note title="Payments could not load">Check your internet and refresh.</Note>
            : !p.rows ? <p role="status" className="of-soft">Loading</p>
            : p.rows.length ? <Rows>{p.rows.map((r) => <Row key={r.key} onPress={() => p.onOpen(r.open)} title={r.title} sub={r.sub} end={r.end} tone={r.tone === "act" ? "go" : r.tone} />)}</Rows>
            : <Note title={head}>{line}</Note>}
          {p.onMore ? <button type="button" className="of-more" onClick={p.onMore}>Older payments</button> : null}
        </div>
        <div className="of-stack of-stack--first">
          <div className="of-card of-taken" role="group" aria-label="So far today">
            <strong>{p.error ? "-" : formatPaise(p.taken)}</strong><small>taken today</small>
            <Way name="Still to collect" end={p.due === null ? "-" : formatPaise(p.due)} part={(p.due ?? 0) / most} />
            <Way name="Spent" end={formatPaise(p.spent)} part={p.spent / most} />
          </div>
          <div className="of-pair"><button type="button" className="of-btn" onClick={p.onAdd}>Money out</button><button type="button" className="of-go" onClick={p.onClose}>Close the day</button></div>
          <HeldRow held={p.held} />
        </div>
      </div>
    </div>
  );
}

/** Paid ahead for a product we still have to order or fit: ours only once the work is done. */
export function HeldRow({ held }: { held: HeldForOrders | null | undefined }) {
  return held?.paise ? <Rows><Row href="/orders" title="Held for orders" sub={`Paid ahead on ${held.orders} ${held.orders === 1 ? "order" : "orders"}`} end={formatPaise(held.paise)} /></Rows> : null;
}

/** A car that went home before it was paid for. */
export function DuePanel({ entry, car, person, now, open, onClose }: { entry: ToCollectEntry<ServiceJob> | null; car: string; person: { name: string; phone: string } | undefined; now: number; open: boolean; onClose: () => void }) {
  if (!entry) return null;
  const { job, jobs, duePaise } = entry;
  const total = jobs.reduce((s, j) => s + j.totalAmount, 0);
  return (
    <SidePanel open={open} title={`${formatPaise(duePaise)} to collect`} sub={[car, person?.name ?? ""].filter(Boolean).join(", ")} onClose={onClose} foot={<Link className="of-go" href={`/jobs/${job.id}`}>{`Take ${formatPaise(duePaise)}`}</Link>}>
      <Reach phone={person?.phone} name={person?.name ?? "the customer"} text={collectMessage(person?.name ?? "", duePaise, car)} />
      <div className="of-card of-sum">
        {jobs.map((j) => <div key={j.id}><span>{workName(j) || "Visit"}</span><span>{formatPaise(j.totalAmount)}</span></div>)}
        {total > duePaise ? <div><span>Already paid</span><span>{`- ${formatPaise(total - duePaise)}`}</span></div> : null}
        <div className="of-sum-all"><span>Left to pay</span><b>{formatPaise(duePaise)}</b></div>
      </div>
      <Rows>
        <Row title={waitingWords(entry.since, now) || "Waiting"} {...(job.payLater?.note ? { sub: job.payLater.note } : {})} />
        <Row href={`/customers/${job.customerId}`} title={person?.name ?? "Customer"} sub="Calls, messages, bills" end="Open" />
      </Rows>
    </SidePanel>
  );
}

export type PaymentActions = { confirm: (p: Payment) => Promise<unknown>; /** Takes a payment nobody finished off the list, and says what was found. */ clear: (p: Payment) => Promise<string>; /** Says what happened: large refunds ask once more. */ refund: (p: Payment, reason: string) => Promise<string> };
export function PaymentPanel({ payment, name, car, bill, open, onClose, act }: { payment: Payment | null; name: string; car: string; bill: string; open: boolean; onClose: () => void; act: PaymentActions }) {
  const { busy, said, run } = useSaving();
  const [step, setStep] = useState<"refund" | null>(null);
  if (!payment) return null;
  const p = payment;
  const back = wasReturned(p);
  const state = p.externalReturnRecordId ? "Returned outside Razorpay" : needsConfirm(p) ? "Not confirmed yet" : isWaiting(p) ? "Never finished" : p.status === "completed" ? "Paid" : statusLabel(p.status);
  return (
    <SidePanel open={open} title={formatPaise(p.amount)} sub={[car, name].filter(Boolean).join(", ")} onClose={onClose}>
      <div className="of-card of-sum">
        <div><span>{state}</span><span>{methodLabel(p.method)}</span></div>
        <div><span>For</span><span>{paidFor(p)}</span></div>
        <div><span>When</span><span>{formatDateTime(p.createdAt)}</span></div>
        {p.manualReference ? <div><span>Reference</span><span>{p.manualReference}</span></div> : null}
        {back && !p.externalReturnRecordId ? <div className="of-sum-all"><span>{p.refundedAt ? `Given back ${formatDate(p.refundedAt)}` : "Given back"}</span><b>{formatPaise(p.refundAmount ?? p.amount)}</b></div> : null}
      </div>
      {p.externalReturnRecordId ? <Note title="Check return before refunding">Reported by owner. Linked payments share one return record. Provider capture and refund amounts are unchanged, and further refunds are blocked.</Note> : null}
      <Said said={said} />
      {needsConfirm(p) ? (
        <Sec title="Is the money in your account?"><div className="of-pair"><button type="button" className="of-go" disabled={busy} onClick={() => void run(() => act.confirm(p), p.membershipId ? "Confirmed. Their Club plan is on." : "Confirmed. The bill is made.")}>{busy ? "Saving" : "Yes, it is"}</button><button type="button" className="of-btn" disabled={busy} onClick={() => void run(() => act.clear(p), (words) => words)}>No, it never came</button></div></Sec>
      ) : isWaiting(p) ? (
        <Sec title="Nobody finished this payment"><button type="button" className="of-go" disabled={busy} onClick={() => void run(() => act.clear(p), (words) => words)}>{busy ? "Checking" : "Check and clear"}</button><p className="of-soft">{p.method === "razorpay_payment_link" ? "We ask Razorpay first. If the money came, it is saved as paid." : "No money is recorded for it."}</p></Sec>
      ) : p.status === "failed" ? <Note title="Nothing to do">The customer can pay again. This line goes away after 2 days.</Note> : null}
      <Rows>
        {p.invoiceId ? <Row href={`/invoices/${p.invoiceId}`} title={bill || "Bill"} sub="See, send or print" end="Open" /> : null}
        {p.jobId ? <Row href={`/jobs/${p.jobId}`} title="The visit" end="Open" /> : p.bookingId ? <Row href={`/bookings/${p.bookingId}`} title="The booking" end="Open" /> : null}
        {p.customerId ? <Row href={`/customers/${p.customerId}`} title={name} sub="Calls, messages, bills" end="Open" /> : null}
        {p.status === "completed" && !p.externalReturnRecordId && step !== "refund" ? <Row onPress={() => setStep("refund")} title="Give money back" sub="All of it, the way they paid" end="Refund" /> : null}
      </Rows>
      {p.status === "completed" && !p.externalReturnRecordId && step === "refund" ? (
        <Sec title={`Give ${formatPaise(p.amount)} back?`}>
          <div className="of-pair"><button type="button" className="of-btn" disabled={busy} onClick={() => setStep(null)}>Keep it</button><button type="button" className="of-go" disabled={busy} onClick={() => { if (!busy) void run(() => act.refund(p, "Given back by the office"), (words) => words).then((ok) => { if (ok) setStep(null); }); }}>{busy ? "Sending" : "Give it back"}</button></div>
        </Sec>
      ) : null}
    </SidePanel>
  );
}
