"use client";

// Team: who is here and who can sign in to the Team app. One person opens in StaffPanel. Staff sign in with their mobile
// number and a 4-digit PIN the owner sets here. The owner is the only admin.
import { useState } from "react";
import { workWord, type AttendanceRecord, type Employee, type StaffAsk, type StaffWork } from "@autodeck/core";
import { mobileKey, pinOk, showMobile } from "../lib/staff-pin-input";
import { formatDate, formatPaise, formatTime } from "../lib/format";
import { Note, Row, Rows, Sec } from "./office-kit";
import { StaffAsks, type AskAnswers } from "./StaffAsks";
import { PinField, WORK_HINT, WorkPick } from "./staff-fields";
import { SidePanel } from "./SidePanel";
import { Said, useSaving } from "./use-saving";
import { monthName, shiftNow, SHIFT_NOW_LABEL } from "./shifts-today";

const ORDER = { working: 0, break: 1, not_in: 2, left: 3, off: 4 } as const;

export function TeamView({ staff, records, carsToday, carsMonth, toCheck, asks, answer, unpaid, failed, onOpen, onAdd }: { staff: Employee[] | null; /** Today's days; null when they could not load. */ records: AttendanceRecord[] | null; carsToday: Record<string, number>; /** Cars finished this month, per person. */ carsMonth: Record<string, number>; /** Days this month the office should look at, per person. */ toCheck: Record<string, number>; asks: readonly StaffAsk[]; answer: AskAnswers; failed: boolean; /** Last month's salaries still to pay. */ unpaid: { month: string; people: { id: string; name: string; duePaise: number }[] }; onOpen: (id: string, month?: string) => void; onAdd: () => void }) {
  const by = new Map((records ?? []).map((r) => [r.employeeId, r]));
  const now = (staff ?? []).filter((s) => !s.terminatedAt && s.active !== false && s.role === "studio").map((e) => ({ e, r: by.get(e.id), at: shiftNow(by.get(e.id)) })).sort((a, b) => ORDER[a.at] - ORDER[b.at] || a.e.name.localeCompare(b.e.name));
  const past = (staff ?? []).filter((s) => s.terminatedAt);
  // From before the owner was the only admin. They cannot sign in until they join the team.
  const old = (staff ?? []).filter((s) => !s.terminatedAt && s.role !== "studio");
  const cars = (id: string) => { const n = carsToday[id] ?? 0; return n ? `, ${n} ${n === 1 ? "car" : "cars"} today` : ""; };
  const month = (id: string) => (carsMonth[id] ? `, ${carsMonth[id]} this month` : "");
  const look = (id: string) => { const n = toCheck[id] ?? 0; return n ? `, ${n} ${n === 1 ? "day" : "days"} to look at` : ""; };
  return (
    <div className="of-page">
      <h1 className="of-only-read">The team</h1>
      <StaffAsks asks={asks} answer={answer} />
      {unpaid.people.length ? <Sec title={`${monthName(unpaid.month)} salary to pay`}><Rows>{unpaid.people.map((p) => <Row key={p.id} onPress={() => onOpen(p.id, unpaid.month)} title={p.name} end={formatPaise(p.duePaise)} />)}</Rows></Sec> : null}
      {records === null ? <Note title="Who is here could not load">Refresh to try again.</Note> : null}
      {failed ? <Note title="The team could not load">Check your internet and refresh.</Note>
        : !staff ? <p role="status" className="of-soft">Loading the team</p>
        : <Sec title="Team" end={<button type="button" className="of-link" onClick={onAdd}>Add someone</button>}>{now.length ? (
          <Rows>
            {now.map(({ e, r, at }) => (
              <Row key={e.id} onPress={() => onOpen(e.id)} title={e.name}
                sub={`${workWord(e)}${r?.checkInAt ? `, since ${formatTime(r.checkInAt)}` : ""}${cars(e.id)}${month(e.id)}${look(e.id)}`}
                end={!e.pinSet ? "Needs a PIN" : records === null ? "Open" : SHIFT_NOW_LABEL[at]} tone={!e.pinSet ? "act" : at === "not_in" ? "late" : at === "working" ? "ok" : "plain"} />
            ))}
          </Rows>
        ) : <Note title="Nobody on the team yet">Add the first person.</Note>}</Sec>}
      {old.length ? <Sec title="Old office entries"><Rows>{old.map((e) => <Row key={e.id} onPress={() => onOpen(e.id)} title={e.name} sub="Cannot sign in" end="Open" />)}</Rows></Sec> : null}
      {past.length ? <Sec title="Left the team"><Rows>{past.map((e) => <Row key={e.id} onPress={() => onOpen(e.id)} title={e.name} sub={[`Left ${formatDate(e.terminatedAt)}`, showMobile(e.phoneKey ?? e.phone)].filter(Boolean).join(", ")} end="Open" />)}</Rows></Sec> : null}
    </div>
  );
}

export function AddStaffPanel({ open, onClose, onAdd }: { open: boolean; onClose: () => void; onAdd: (i: { name: string; phone: string; work: StaffWork | null; pin: string }) => Promise<unknown> }) {
  const { busy, said, run } = useSaving();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [work, setWork] = useState<StaffWork | null | undefined>(undefined);
  const [pin, setPin] = useState("");
  const key = mobileKey(phone);
  const ready = name.trim().length >= 2 && key !== null && pinOk(pin) && work !== undefined;
  return (
    <SidePanel open={open} title="Add someone" sub="They sign in to the Team app" onClose={onClose}>
      <form className="of-write" onSubmit={(ev) => { ev.preventDefault(); if (!ready || !key || work === undefined) return; void run(() => onAdd({ name: name.trim(), phone: key, work, pin }), `${name.trim()} is added. Tell them the PIN yourself.`).then((ok) => { if (ok) { setName(""); setPhone(""); setWork(undefined); setPin(""); } }); }}>
        <input className="of-field" aria-label="Name" placeholder="Name" autoComplete="off" disabled={busy} value={name} onChange={(e) => setName(e.target.value)} />
        <div className="of-price-time">
          <input className="of-field" type="tel" inputMode="numeric" aria-label="Mobile" placeholder="Mobile" autoComplete="off" disabled={busy} value={phone} onChange={(e) => setPhone(e.target.value)} />
          <PinField value={pin} label="PIN" disabled={busy} onChange={setPin} />
        </div>
        <WorkPick value={work} disabled={busy} onPick={setWork} />
        {work ? <p className="of-soft">{WORK_HINT[work]}</p> : null}
        <Said said={said} />
        <button type="submit" className="of-go" disabled={busy || !ready}>{busy ? "Saving" : "Add them"}</button>
        <p className="of-soft">Five wrong PINs lock it for 15 minutes. A new PIN opens it.</p>
      </form>
    </SidePanel>
  );
}
