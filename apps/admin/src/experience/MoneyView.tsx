"use client";

// Money: today in one list, with a panel for each line. Month and Bills are the other two sides of the switch.
import { useState, type ReactNode } from "react";
import Link from "next/link";
import type { Expense, ExpenseCategory, ExpensePaidVia, Payment, ServiceJob, ToCollectEntry } from "@autodeck/core";
import { collectMessage, expensePatch, isWaiting, MONEY_FILTERS, needsConfirm, paidFor, SPENT_ON, SPENT_WITH, waitingWords, wasReturned, type ExpensePatch, type MoneyFilter, type MoneyRow } from "../lib/office-money";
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

export function MoneyView(p: { rows: MoneyRow[] | null; error: boolean; filter: MoneyFilter; onFilter: (f: MoneyFilter) => void; search: string; onSearch: (q: string) => void; notices?: ReactNode; refunds?: ReactNode; taken: number; due: number | null; spent: number; onOpen: (o: MoneyRow["open"]) => void; onAdd: () => void; onClose: () => void; onMore?: (() => void) | undefined }) {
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
        </div>
      </div>
    </div>
  );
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

export type PaymentActions = { confirm: (p: Payment) => Promise<unknown>; /** Says what happened: large refunds ask once more. */ refund: (p: Payment, reason: string) => Promise<string> };
export function PaymentPanel({ payment, name, car, bill, open, onClose, act }: { payment: Payment | null; name: string; car: string; bill: string; open: boolean; onClose: () => void; act: PaymentActions }) {
  const { busy, said, run } = useSaving();
  const [step, setStep] = useState<"confirm" | "refund" | null>(null);
  const [reason, setReason] = useState("");
  if (!payment) return null;
  const p = payment;
  const back = wasReturned(p);
  const state = p.externalReturnRecordId ? "Returned outside Razorpay" : needsConfirm(p) ? "Not confirmed yet" : isWaiting(p) ? "Not paid yet" : p.status === "completed" ? "Paid" : statusLabel(p.status);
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
        step === "confirm"
          ? <Sec title="Is the money in your account?"><div className="of-pair"><button type="button" className="of-btn" disabled={busy} onClick={() => setStep(null)}>Not yet</button><button type="button" className="of-go" disabled={busy} onClick={() => void run(() => act.confirm(p), p.membershipId ? "Confirmed. Their Club plan is on." : "Confirmed. The bill is made.").then(() => setStep(null))}>{busy ? "Saving" : "Yes, it is"}</button></div></Sec>
          : <button type="button" className="of-go" onClick={() => setStep("confirm")}>Confirm this payment</button>
      ) : null}
      <Rows>
        {p.invoiceId ? <Row href={`/invoices/${p.invoiceId}`} title={bill || "Bill"} sub="See, send or print" end="Open" /> : null}
        {p.jobId ? <Row href={`/jobs/${p.jobId}`} title="The visit" end="Open" /> : p.bookingId ? <Row href={`/bookings/${p.bookingId}`} title="The booking" end="Open" /> : null}
        {p.customerId ? <Row href={`/customers/${p.customerId}`} title={name} sub="Calls, messages, bills" end="Open" /> : null}
        {p.status === "completed" && !p.externalReturnRecordId && step !== "refund" ? <Row onPress={() => setStep("refund")} title="Give money back" sub="All of it, the way they paid" end="Refund" /> : null}
      </Rows>
      {p.status === "completed" && !p.externalReturnRecordId && step === "refund" ? (
        <Sec title={`Give ${formatPaise(p.amount)} back?`}>
          <form className="of-card of-answer" onSubmit={(e) => { e.preventDefault(); if (!busy && reason.trim()) void run(() => act.refund(p, reason.trim()), (words) => words).then((ok) => { if (ok) { setStep(null); setReason(""); } }); }}>
            <input className="of-field" aria-label="Reason for giving money back" placeholder="Why" maxLength={300} disabled={busy} value={reason} onChange={(e) => setReason(e.target.value)} />
            <div className="of-pair"><button type="button" className="of-btn" disabled={busy} onClick={() => { setStep(null); setReason(""); }}>Keep it</button><button type="submit" className="of-go" disabled={busy || !reason.trim()}>{busy ? "Sending" : "Give it back"}</button></div>
          </form>
        </Sec>
      ) : null}
    </SidePanel>
  );
}

export type Spent = { amountPaise: number; category: ExpenseCategory; paidVia: ExpensePaidVia; vendor: string; date: string; notes: string };
/** Money out: a new entry, or one put right. Mount with a new key for each entry. */
export function SpendPanel({ entry, today, open, onClose, onAdd, onChange, onDelete }: { entry: Expense | null; today: string; open: boolean; onClose: () => void; onAdd: (s: Spent) => Promise<unknown>; onChange: (e: Expense, patch: ExpensePatch) => Promise<unknown>; onDelete: (e: Expense) => Promise<unknown> }) {
  const { busy, said, run } = useSaving();
  const [amount, setAmount] = useState(entry ? String(entry.amount / 100) : "");
  const [category, setCategory] = useState<ExpenseCategory>(entry?.category ?? "SUPPLIES");
  const [paidVia, setPaidVia] = useState<ExpensePaidVia>(entry?.paidVia ?? "CASH");
  const [vendor, setVendor] = useState(entry?.vendor ?? "");
  const [date, setDate] = useState(entry?.date ?? today);
  const [notes, setNotes] = useState(entry?.notes ?? "");
  const [sure, setSure] = useState(false);
  const paise = Math.round(Number(amount) * 100);
  const ready = amount.trim() !== "" && Number.isSafeInteger(paise) && paise > 0 && !!date;
  const typed: Spent = { amountPaise: paise, category, paidVia, vendor: vendor.trim(), date, notes: notes.trim() };
  const patch = entry && ready ? expensePatch(entry, typed) : {};
  const nothing = !!entry && Object.keys(patch).length === 0;
  const pick = <T extends string>(label: string, names: Record<T, string>, value: T, on: (v: T) => void) => (
    <Sec title={label}><div className="of-picks of-picks--wrap" role="group" aria-label={label}>{(Object.keys(names) as T[]).map((v) => <button key={v} type="button" className="of-chip" disabled={busy} aria-pressed={v === value} onClick={() => on(v)}>{names[v]}</button>)}</div></Sec>
  );
  return (
    <SidePanel open={open} title={entry ? "Put this right" : "Money out"} sub={entry ? `${SPENT_ON[entry.category]}, ${formatDate(entry.date)}` : "Cash counts against the drawer"} onClose={onClose}>
      <form className="of-write of-write--wide" onSubmit={(e) => {
        e.preventDefault();
        if (busy || !ready || nothing) return;
        if (entry) void run(() => onChange(entry, patch), "Saved.");
        else void run(() => onAdd(typed), "Saved in Money.").then((ok) => { if (ok) { setAmount(""); setVendor(""); setNotes(""); } });
      }}>
        <div className="of-price-time">
          <input className="of-field" inputMode="decimal" aria-label="Amount in rupees" placeholder="How much, ₹" disabled={busy} value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))} />
          <input className="of-field" type="date" aria-label="Day" disabled={busy} value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        {pick("What for?", SPENT_ON, category, setCategory)}
        {pick("Paid with", SPENT_WITH, paidVia, setPaidVia)}
        <input className="of-field" aria-label="Who was paid" placeholder="Who was paid, if you like" maxLength={120} disabled={busy} value={vendor} onChange={(e) => setVendor(e.target.value)} />
        <input className="of-field" aria-label="Note" placeholder="Note, if any" maxLength={300} disabled={busy} value={notes} onChange={(e) => setNotes(e.target.value)} />
        <Said said={said} />
        <button type="submit" className="of-go" disabled={busy || !ready || nothing}>{busy ? "Saving" : entry ? "Save changes" : "Save"}</button>
      </form>
      {entry ? <Rows>{sure
        ? <Row onPress={() => { if (!busy) void run(() => onDelete(entry), "Deleted.").then((ok) => { setSure(false); if (ok) onClose(); }); }} title="Delete this entry?" sub="It leaves the month's numbers" end={busy ? "Saving" : "Yes, delete"} tone="late" />
        : <Row onPress={() => setSure(true)} title="Entered by mistake" end="Delete" />}</Rows> : null}
    </SidePanel>
  );
}
