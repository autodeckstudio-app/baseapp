"use client";

import { useEffect, useState } from "react";
import type { Expense, ExpenseCategory, ExpensePaidVia } from "@autodeck/core";
import { expensePatch, SPENT_ON, SPENT_WITH, spendKinds, type ExpensePatch, type Spent } from "../lib/office-money";
import { getFloorPeople, type FloorPerson } from "../lib/staff-service";
import { formatDate, formatPaise } from "../lib/format";
import { Note, Row, Rows, Sec } from "./office-kit";
import { SidePanel } from "./SidePanel";
import { Said, useSaving } from "./use-saving";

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
  // An advance comes off one person's salary, so it needs a name.
  const [people, setPeople] = useState<FloorPerson[] | null>(null);
  const [person, setPerson] = useState<FloorPerson | null>(null);
  const advance = !entry && category === "SALARY_ADVANCE";
  useEffect(() => { if (advance && !people) void run(async () => setPeople(await getFloorPeople()), ""); }, [advance]);
  const paise = Math.round(Number(amount) * 100);
  const ready = amount.trim() !== "" && Number.isSafeInteger(paise) && paise > 0 && !!date && (!advance || !!person);
  const typed: Spent = { amountPaise: paise, category, paidVia, vendor: advance && person ? person.name : vendor.trim(), date, notes: notes.trim(), ...(advance && person ? { personId: person.id } : {}) };
  const patch = entry && ready ? expensePatch(entry, typed) : {};
  const nothing = !!entry && Object.keys(patch).length === 0;
  const pick = <T extends string>(label: string, keys: T[], names: Record<T, string>, value: T, on: (v: T) => void) => (
    <Sec title={label}><div className="of-picks of-picks--wrap" role="group" aria-label={label}>{keys.map((v) => <button key={v} type="button" className="of-chip" disabled={busy} aria-pressed={v === value} onClick={() => on(v)}>{names[v]}</button>)}</div></Sec>
  );
  if (entry?.category === "SALARY") return (
    <SidePanel open={open} title={entry.vendor ?? "Salary"} sub={`Salary, ${formatDate(entry.date)}`} onClose={onClose}>
      <div className="of-card of-sum"><div className="of-sum-all"><span>{SPENT_WITH[entry.paidVia]}</span><b>{formatPaise(entry.amount)}</b></div></div>
      <Rows><Row href="/staff" title="Paid by mistake" sub="Open the person and undo that month" end="Team" /></Rows>
    </SidePanel>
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
        {pick("What for?", spendKinds(entry), SPENT_ON, category, setCategory)}
        {advance && people ? <Sec title="Whose?">{people.length ? <div className="of-picks of-picks--wrap" role="group" aria-label="Whose advance">{people.map((p) => <button key={p.id} type="button" className="of-chip" disabled={busy} aria-pressed={p.id === person?.id} onClick={() => setPerson(p)}>{p.name}</button>)}</div> : <Note title="Nobody on the team yet" />}</Sec> : null}
        {pick("Paid with", Object.keys(SPENT_WITH) as ExpensePaidVia[], SPENT_WITH, paidVia, setPaidVia)}
        {advance ? null : <input className="of-field" aria-label="Who was paid" placeholder="Who was paid, if you like" maxLength={120} disabled={busy} value={vendor} onChange={(e) => setVendor(e.target.value)} />}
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
