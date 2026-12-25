"use client";

// One person on the team: today, the cars they have, a month of days, their pay, their sign-in, and leaving.
// The owner reads top to bottom: what needs a look first, what is rarely changed folded at the end.
import { useState } from "react";
import { daysText, monthDates, payDue, STAFF_TEAM_LABEL, type AttendanceRecord, type AttendanceStatus, type Employee, type ExpensePaidVia, type StaffDay, type StaffMonth, type StaffPayTerms, type StaffTeam } from "@autodeck/core";
import { mobileKey, pinOk } from "../lib/staff-pin-input";
import { SPENT_WITH } from "../lib/office-money";
import { formatDate, formatDayLong, formatPaise, formatTime } from "../lib/format";
import { Fold, Named, Note, Reach, Row, Rows, Sec } from "./office-kit";
import { OfficeIcon } from "./OfficeIcon";
import { SidePanel } from "./SidePanel";
import { Said, useSaving } from "./use-saving";
import { checkWords, clockOf, hoursText, minutesWorked, monthName, shiftMonth, shiftNow, SHIFT_NOW_LABEL } from "./shifts-today";
import { PinField, TeamPick } from "./staff-fields";

const KINDS: readonly (readonly [AttendanceStatus, string])[] = [["PRESENT", "Full day"], ["HALF_DAY", "Half day"], ["ON_LEAVE", "Paid leave"], ["ABSENT", "Away, not paid"]];
const KIND_WORD = Object.fromEntries(KINDS) as Record<AttendanceStatus, string>;
const WEEK = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const rupees = (v: string) => Math.round(Number(v) * 100);
const onlyMoney = (v: string) => v.replace(/[^\d.]/g, "");

export interface DaySave { date: string; status: AttendanceStatus; note: string; times: { in: string; out: string | null } | null }
export interface SalaryGiven { month: string; extraPaise: number; extraNote: string; paidVia: ExpensePaidVia; paidOn: string; duePaise: number }
export type StaffActions = {
  rename: (e: Employee, name: string) => Promise<unknown>;
  team: (e: Employee, team: StaffTeam) => Promise<unknown>;
  pin: (e: Employee, phone: string, pin: string) => Promise<unknown>;
  day: (e: Employee, d: DaySave) => Promise<unknown>;
  terms: (e: Employee, t: StaffPayTerms) => Promise<unknown>;
  pay: (e: Employee, s: SalaryGiven) => Promise<unknown>;
  unpay: (e: Employee, month: string) => Promise<unknown>;
  remove: (e: Employee) => Promise<unknown>;
  restore: (e: Employee) => Promise<unknown>;
  /** An entry from the old office role becomes ordinary team staff. */
  join: (e: Employee) => Promise<unknown>;
};
export interface StaffCar { id: string; title: string; sub: string; now: boolean }
type Run = ReturnType<typeof useSaving>["run"];

export function StaffPanel({ person, today, day, month, data, cars, open, onMonth, onClose, act }: { person: Employee | null; /** Today's record. */ today: AttendanceRecord | undefined; day: string; month: string; /** That month's days and pay; null while loading. */ data: StaffMonth | "failed" | null; cars: StaffCar[]; open: boolean; onMonth: (m: string) => void; onClose: () => void; act: StaffActions }) {
  const { busy, said, run } = useSaving();
  const [phone, setPhone] = useState(person?.phoneKey ?? mobileKey(person?.phone) ?? "");
  const [pin, setPin] = useState("");
  const [name, setName] = useState(person?.name ?? "");
  const [sure, setSure] = useState(false);
  if (!person) return null;
  const e = person, gone = !!e.terminatedAt, key = mobileKey(phone), at = shiftNow(today);
  const close = () => { setSure(false); onClose(); };
  const reach = <Reach phone={e.phoneKey ? `+91${e.phoneKey}` : e.phone} name={e.name} />;
  if (e.role !== "studio") return (
    <SidePanel open={open} title={e.name} sub="Old office entry" onClose={close}>
      {reach}<Said said={said} />
      <Note title="They cannot sign in">Only you use Office. Move them to the team, then set a PIN for the Team app.</Note>
      <button type="button" className="of-go" disabled={busy} onClick={() => void run(() => act.join(e), "Moved to the team. Set a PIN next.")}>Move to the team</button>
    </SidePanel>
  );
  return (
    <SidePanel open={open} title={e.name} sub={gone ? `Left on ${formatDate(e.terminatedAt)}` : today?.checkInAt ? `${SHIFT_NOW_LABEL[at]}, since ${formatTime(today.checkInAt)}` : SHIFT_NOW_LABEL[at]} onClose={close}>
      {reach}<Said said={said} />
      {gone ? <button type="button" className="of-go" disabled={busy} onClick={() => void run(() => act.restore(e), `${e.name} is back. Set a new PIN so they can sign in.`)}>Bring back</button> : null}
      {cars.some((c) => c.now) ? <Sec title="Has now"><Rows>{cars.filter((c) => c.now).map((c) => <Row key={c.id} href={`/jobs/${c.id}`} title={c.title} sub={c.sub} end="Open" />)}</Rows></Sec> : null}
      <div className="of-month">
        <button type="button" className="of-round" aria-label="Month before" onClick={() => onMonth(shiftMonth(month, -1))}><OfficeIcon name="back" size={18} /></button>
        <b>{monthName(month)}</b>
        <button type="button" className="of-round" aria-label="Month after" disabled={month >= day.slice(0, 7)} onClick={() => onMonth(shiftMonth(month, 1))}><OfficeIcon name="next" size={18} /></button>
      </div>
      {data === null ? <p role="status" className="of-soft">Loading</p>
        : data === "failed" ? <Note title="This month could not load">Close and open again.</Note>
        : <><Days key={`d${month}`} e={e} data={data} day={day} busy={busy} run={run} act={act} /><Pay key={`p${month}${data.paid ? "y" : ""}`} e={e} data={data} month={month} day={day} busy={busy} run={run} act={act} /></>}
      {cars.some((c) => !c.now) ? <Fold title={`Worked on, last ${cars.filter((c) => !c.now).length}`}>{cars.filter((c) => !c.now).map((c) => <Row key={c.id} href={`/jobs/${c.id}`} title={c.title} sub={c.sub} end="Open" />)}</Fold> : null}
      {gone ? null : <>
        <Sec title="Team"><TeamPick value={e.team ?? "both"} disabled={busy} onPick={(t) => void run(() => act.team(e, t), t === "both" ? "They see the whole floor first." : `They see ${STAFF_TEAM_LABEL[t]} first.`)} /></Sec>
        <Sec title={e.pinSet ? "New PIN" : "Set a PIN"}>
          <form className="of-card of-answer" onSubmit={(ev) => { ev.preventDefault(); if (key && pinOk(pin)) void run(() => act.pin(e, key, pin), "Saved. Tell them the PIN yourself. They sign in again with it.").then((ok) => { if (ok) setPin(""); }); }}>
            <div className="of-price-time">
              <input className="of-field" type="tel" inputMode="numeric" aria-label={`Mobile for ${e.name}`} placeholder="Mobile" disabled={busy} value={phone} onChange={(ev) => setPhone(ev.target.value)} />
              <PinField value={pin} label={`New PIN for ${e.name}`} disabled={busy} onChange={setPin} />
            </div>
            <button type="submit" className="of-go" disabled={busy || !key || !pinOk(pin)}>Save the PIN</button>
          </form>
        </Sec>
        <Sec title="Name">
          <form className="of-card of-size" onSubmit={(ev) => { ev.preventDefault(); if (name.trim().length >= 2 && name.trim() !== e.name) void run(() => act.rename(e, name.trim()), "Saved. Finished work keeps the old name."); }}>
            <input className="of-field" aria-label="Name" maxLength={100} disabled={busy} value={name} onChange={(ev) => setName(ev.target.value)} />
            <button type="submit" className="of-btn" disabled={busy || name.trim().length < 2 || name.trim() === e.name}>Save</button>
          </form>
        </Sec>
        <Rows>
          {sure ? <Row onPress={() => { if (!busy) void run(() => act.remove(e), `${e.name} can no longer sign in.`).then((ok) => { setSure(false); if (ok) onClose(); }); }} title={`Remove ${e.name}?`} sub="Their sign-in stops and their cars go back to the team" end={busy ? "Saving" : "Yes, remove"} tone="late" />
            : <Row onPress={() => setSure(true)} title="Left the team" sub="You can bring them back later" end="Remove" />}
        </Rows>
      </>}
    </SidePanel>
  );
}

function dayLine(d: StaffDay): string {
  const r = d.record;
  if (!r) return d.expected ? "No record" : "Day off";
  if (!r.checkInAt) return KIND_WORD[r.status];
  const kind = r.status === "PRESENT" ? "" : `${KIND_WORD[r.status]}, `;
  const rest = r.breaks.length ? `, ${r.breaks.length} ${r.breaks.length === 1 ? "break" : "breaks"}` : "";
  return `${kind}${formatTime(r.checkInAt)} to ${r.checkOutAt ? formatTime(r.checkOutAt) : "now"}${rest}`;
}

function Days({ e, data, day, busy, run, act }: { e: Employee; data: StaffMonth; day: string; busy: boolean; run: Run; act: StaffActions }) {
  const [edit, setEdit] = useState<string | null>(null);
  const days = [...data.pay.days].reverse();
  const look = data.paid ? [] : days.filter((d) => d.check);
  const line = (d: StaffDay) => {
    const m = d.record ? minutesWorked(d.record) : 0;
    return (
      <div key={d.date}>
        <Row title={formatDayLong(d.date)} sub={d.check ? `${dayLine(d)}. ${checkWords(d)}` : dayLine(d)} end={m ? hoursText(m) : "Set"} tone={d.check ? "late" : m ? "plain" : "act"} onPress={() => setEdit(edit === d.date ? null : d.date)} />
        {edit === d.date ? <DayForm d={d} today={day} busy={busy} onSave={(s) => void run(() => act.day(e, s), "Saved. The month is worked out again.").then((ok) => { if (ok) setEdit(null); })} /> : null}
      </div>
    );
  };
  return (
    <>
      {look.length ? <Sec title={look.length === 1 ? "One day to look at" : `${look.length} days to look at`}><Rows>{look.slice(0, 5).map(line)}</Rows>{look.length > 5 ? <Fold title={`${look.length - 5} more`}>{look.slice(5).map(line)}</Fold> : null}</Sec> : null}
      <Sec title="Days" end={<span className="of-soft">{`${daysText(data.pay.halves)} of ${data.pay.workingDays} working days`}</span>}>
        {days.length ? <Fold title={look.length ? "The other days" : "Every day"}>{days.filter((d) => !look.includes(d)).map(line)}</Fold> : <Note title="No days yet this month" />}
      </Sec>
    </>
  );
}

function DayForm({ d, today, busy, onSave }: { d: StaffDay; today: string; busy: boolean; onSave: (s: DaySave) => void }) {
  const r = d.record;
  const [status, setStatus] = useState<AttendanceStatus>(r?.status ?? "PRESENT");
  const [from, setFrom] = useState(clockOf(r?.checkInAt));
  const [to, setTo] = useState(clockOf(r?.checkOutAt));
  const [note, setNote] = useState(r?.notes ?? "");
  const came = status === "PRESENT" || status === "HALF_DAY";
  // Saving the same times again is how the office says a day closed for them was right.
  const ready = !came || (!from && !to) || (!!from && (!!to || d.date === today));
  return (
    <form className="of-in of-answer" onSubmit={(ev) => { ev.preventDefault(); if (ready && !busy) onSave({ date: d.date, status, note: note.trim(), times: came && from ? { in: from, out: to || null } : null }); }}>
      <select className="of-field" aria-label="What kind of day" disabled={busy} value={status} onChange={(ev) => setStatus(ev.target.value as AttendanceStatus)}>{KINDS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
      {came ? <div className="of-price-time">
        <Named name="Came"><input className="of-field" type="time" aria-label="Came" disabled={busy} value={from} onChange={(ev) => setFrom(ev.target.value)} /></Named>
        <Named name="Left"><input className="of-field" type="time" aria-label="Left" disabled={busy} value={to} onChange={(ev) => setTo(ev.target.value)} /></Named>
      </div> : null}
      <input className="of-field" aria-label="Note" placeholder="Note, if any" maxLength={300} disabled={busy} value={note} onChange={(ev) => setNote(ev.target.value)} />
      <button type="submit" className="of-go" disabled={busy || !ready}>Save the day</button>
    </form>
  );
}

function Pay({ e, data, month, day, busy, run, act }: { e: Employee; data: StaffMonth; month: string; day: string; busy: boolean; run: Run; act: StaffActions }) {
  const t = data.terms;
  const [edit, setEdit] = useState(!t);
  const [salary, setSalary] = useState(t ? String(t.monthlyPaise / 100) : "");
  const [dayOff, setDayOff] = useState(t ? String(t.dayOff ?? "") : "0");
  const [from, setFrom] = useState(t?.from ?? data.pay.days.find((d) => d.record)?.date ?? (day.startsWith(month) ? day : `${month}-01`));
  const [extra, setExtra] = useState("");
  const [less, setLess] = useState(false);
  const [why, setWhy] = useState("");
  const [via, setVia] = useState<ExpensePaidVia>("CASH");
  const [on, setOn] = useState(day);
  const [sure, setSure] = useState(false);
  if (data.paid) {
    const s = data.paid;
    return (
      <Sec title="Pay">
        <div className="of-card of-sum">
          <div><span>{`${daysText(s.halves)} of ${s.workingDays} days`}</span><span>{formatPaise(s.earnedPaise)}</span></div>
          {s.advancePaise ? <div><span>Advances</span><span>{`- ${formatPaise(s.advancePaise)}`}</span></div> : null}
          {s.extraPaise ? <div><span>{s.extraNote ?? "Extra"}</span><span>{`${s.extraPaise < 0 ? "- " : ""}${formatPaise(Math.abs(s.extraPaise))}`}</span></div> : null}
          <div className="of-sum-all"><span>{`Paid ${formatDate(s.paidOn)}, ${SPENT_WITH[s.paidVia]}`}</span><b>{formatPaise(s.paidPaise)}</b></div>
        </div>
        <Rows>{sure ? <Row onPress={() => { if (!busy) void run(() => act.unpay(e, month), "Undone. The spending line is gone too.").then(() => setSure(false)); }} title="Undo this salary?" sub="It also leaves the month's spending" end={busy ? "Saving" : "Yes, undo"} tone="late" /> : <Row onPress={() => setSure(true)} title="Paid by mistake" end="Undo" />}</Rows>
      </Sec>
    );
  }
  const paise = rupees(salary), okTerms = salary.trim() !== "" && Number.isSafeInteger(paise) && paise > 0 && !!from;
  const save = (ev: { preventDefault: () => void }) => { ev.preventDefault(); if (okTerms) void run(() => act.terms(e, { monthlyPaise: paise, dayOff: dayOff === "" ? null : Number(dayOff), from }), "Saved. Only you can see pay.").then((ok) => { if (ok) setEdit(false); }); };
  const extraPaise = (rupees(extra || "0") || 0) * (less ? -1 : 1);
  const { duePaise, overPaise } = payDue({ earnedPaise: data.pay.earnedPaise, advancePaise: data.advancePaise, extraPaise });
  const over = !data.active || day >= (monthDates(month).at(-1) ?? "");
  const left = data.pay.days.filter((d) => d.check).length;
  const ready = duePaise > 0 && (extraPaise === 0 || why.trim() !== "") && !!on;
  return (
    <Sec title="Pay" end={t ? <button type="button" className="of-link" onClick={() => setEdit(!edit)}>{edit ? "Close" : `${formatPaise(t.monthlyPaise)} a month`}</button> : undefined}>
      {edit ? (
        <form className="of-card of-answer" onSubmit={save}>
          <Named name="Salary for a month, ₹"><input className="of-field" inputMode="decimal" aria-label="Salary for a month in rupees" disabled={busy} value={salary} onChange={(ev) => setSalary(onlyMoney(ev.target.value))} /></Named>
          <div className="of-price-time">
            <Named name="Day off"><select className="of-field" aria-label="Day off" disabled={busy} value={dayOff} onChange={(ev) => setDayOff(ev.target.value)}>{WEEK.map((w, i) => <option key={w} value={i}>{w}</option>)}<option value="">None</option></select></Named>
            <Named name="Paid from"><input className="of-field" type="date" aria-label="Paid from" disabled={busy} value={from} onChange={(ev) => setFrom(ev.target.value)} /></Named>
          </div>
          <button type="submit" className="of-go" disabled={busy || !okTerms}>Save the salary</button>
        </form>
      ) : null}
      {t ? (
        <form className="of-card of-answer" onSubmit={(ev) => { ev.preventDefault(); if (ready && over && !busy) void run(() => act.pay(e, { month, extraPaise, extraNote: why.trim(), paidVia: via, paidOn: on, duePaise }), "Saved, and added to what the studio spent."); }}>
          <div className="of-sum">
            <div><span>{`${daysText(data.pay.halves)} of ${data.pay.workingDays} days`}</span><span>{formatPaise(data.pay.earnedPaise)}</span></div>
            {data.advancePaise ? <div><span>Advances</span><span>{`- ${formatPaise(data.advancePaise)}`}</span></div> : null}
            {extraPaise ? <div><span>{why.trim() || "Extra"}</span><span>{`${extraPaise < 0 ? "- " : ""}${formatPaise(Math.abs(extraPaise))}`}</span></div> : null}
            <div className="of-sum-all"><span>{over ? "To pay" : "So far"}</span><b>{formatPaise(duePaise)}</b></div>
          </div>
          {overPaise ? <p className="of-soft">{`They already had ${formatPaise(overPaise)} more than they earned.`}</p> : null}
          {over ? <>
            <div className="of-seg of-seg--wide" role="group" aria-label="Extra amount"><button type="button" aria-pressed={!less} disabled={busy} onClick={() => setLess(false)}>Add</button><button type="button" aria-pressed={less} disabled={busy} onClick={() => setLess(true)}>Take off</button></div>
            <div className="of-price-time">
              <input className="of-field" inputMode="decimal" aria-label="Extra in rupees" placeholder="Amount, if any" disabled={busy} value={extra} onChange={(ev) => setExtra(onlyMoney(ev.target.value))} />
              <input className="of-field" aria-label="What the extra is for" placeholder="What for" maxLength={200} disabled={busy} value={why} onChange={(ev) => setWhy(ev.target.value)} />
            </div>
            <div className="of-price-time">
              <select className="of-field" aria-label="Paid with" disabled={busy} value={via} onChange={(ev) => setVia(ev.target.value as ExpensePaidVia)}>{(Object.keys(SPENT_WITH) as ExpensePaidVia[]).map((v) => <option key={v} value={v}>{SPENT_WITH[v]}</option>)}</select>
              <input className="of-field" type="date" aria-label="Paid on" max={day} disabled={busy} value={on} onChange={(ev) => setOn(ev.target.value)} />
            </div>
            {left ? <p className="of-soft">{left === 1 ? "One day still needs a look." : `${left} days still need a look.`}</p> : null}
            <button type="submit" className="of-go" disabled={busy || !ready}>{duePaise ? `Mark ${formatPaise(duePaise)} as paid` : "Nothing to pay"}</button>
          </> : <p className="of-soft">Pay it from the last day of the month. Money given earlier is a salary advance, in Money.</p>}
        </form>
      ) : null}
    </Sec>
  );
}
