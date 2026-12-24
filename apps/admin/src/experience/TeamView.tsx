"use client";

// Team: who is here, who can sign in to the Team app, and each person's days. Staff sign in with their mobile
// number and a 4-digit PIN the owner sets here. The owner is the only admin.
import { useState } from "react";
import { STAFF_TEAM_LABEL, type AttendanceRecord, type AttendanceStatus, type Employee, type StaffTeam } from "@autodeck/core";
import { mobileKey, pinOk, showMobile } from "../lib/staff-pin-input";
import { formatDayLong, formatTime } from "../lib/format";
import { Note, Reach, Row, Rows, Sec } from "./office-kit";
import { PeopleSwitch } from "./PeopleView";
import { SidePanel } from "./SidePanel";
import { hoursText, minutesWorked, shiftNow, SHIFT_NOW_LABEL } from "./shifts-today";

const TEAMS: readonly (readonly [StaffTeam, string])[] = [["studio", "Studio"], ["garage", "Garage"], ["both", "Both"]];
const DAYS: readonly (readonly [AttendanceStatus, string])[] = [["PRESENT", "Full day"], ["HALF_DAY", "Half day"], ["ON_LEAVE", "On leave"], ["ABSENT", "Did not come"]];
const DAY_WORD = Object.fromEntries(DAYS) as Record<AttendanceStatus, string>;
const teamWord = (t: StaffTeam | undefined) => (t && t !== "both" ? STAFF_TEAM_LABEL[t] : "Both teams");
const ORDER = { working: 0, break: 1, not_in: 2, left: 3, off: 4 } as const;

export function TeamView({ staff, records, carsToday, failed, onOpen, onAdd }: { staff: Employee[] | null; /** Today's days; null when they could not load. */ records: AttendanceRecord[] | null; carsToday: Record<string, number>; failed: boolean; onOpen: (id: string) => void; onAdd: () => void }) {
  const by = new Map((records ?? []).map((r) => [r.employeeId, r]));
  const now = (staff ?? []).filter((s) => !s.terminatedAt && s.active !== false && s.role === "studio").map((e) => ({ e, r: by.get(e.id), at: shiftNow(by.get(e.id)) })).sort((a, b) => ORDER[a.at] - ORDER[b.at] || a.e.name.localeCompare(b.e.name));
  const past = (staff ?? []).filter((s) => s.terminatedAt);
  const cars = (id: string) => { const n = carsToday[id] ?? 0; return n ? `, ${n} ${n === 1 ? "car" : "cars"} today` : ""; };
  return (
    <div className="of-page">
      <h1 className="of-only-read">Team</h1>
      <div className="of-tools-row of-tools-row--ends"><PeopleSwitch at="team" /><button type="button" className="of-go of-go--small" onClick={onAdd}>Add someone</button></div>
      {records === null ? <Note title="Who is here could not load">Refresh to try again.</Note> : null}
      {failed ? <Note title="The team could not load">Check your internet and refresh.</Note>
        : !staff ? <p role="status" className="of-soft">Loading the team</p>
        : now.length ? (
          <Rows>
            {now.map(({ e, r, at }) => (
              <Row key={e.id} onPress={() => onOpen(e.id)} title={e.name}
                sub={`${teamWord(e.team)}${r?.checkInAt ? `, since ${formatTime(r.checkInAt)}` : ""}${cars(e.id)}`}
                end={!e.pinSet ? "Needs a PIN" : records === null ? "Open" : SHIFT_NOW_LABEL[at]} tone={!e.pinSet ? "act" : at === "not_in" ? "late" : at === "working" ? "ok" : "plain"} />
            ))}
          </Rows>
        ) : <Note title="Nobody on the team yet">Add the first person.</Note>}
      {past.length ? <Sec title="Left the team"><Rows>{past.map((e) => <Row key={e.id} title={e.name} sub={showMobile(e.phoneKey ?? e.phone) || "No mobile"} end="Cannot sign in" tone="plain" />)}</Rows></Sec> : null}
    </div>
  );
}

type Save = (work: () => Promise<unknown>, done: string) => Promise<boolean>;
/** One save at a time, with what went wrong in plain words. */
function useSaving(): { busy: boolean; said: { ok: boolean; text: string } | null; run: Save } {
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null);
  const run: Save = async (work, done) => {
    setBusy(true); setSaid(null);
    try { await work(); setSaid({ ok: true, text: done }); return true; }
    catch (e) { setSaid({ ok: false, text: e instanceof Error && e.message ? e.message : "That was not saved. Try again." }); return false; }
    finally { setBusy(false); }
  };
  return { busy, said, run };
}
const Said = ({ said }: { said: { ok: boolean; text: string } | null }) => (said ? <p role={said.ok ? "status" : "alert"} className={said.ok ? "of-soft" : "of-error"}>{said.text}</p> : null);
const Pin = ({ value, label, disabled, onChange }: { value: string; label: string; disabled: boolean; onChange: (v: string) => void }) => <input className="of-field" type="password" inputMode="numeric" maxLength={4} autoComplete="new-password" aria-label={label} placeholder="4 numbers" disabled={disabled} value={value} onChange={(e) => onChange(e.target.value.replace(/\D/g, ""))} />;
const TeamPick = ({ value, disabled, onPick }: { value: StaffTeam; disabled: boolean; onPick: (t: StaffTeam) => void }) => <div className="of-seg of-seg--wide" role="group" aria-label="Team">{TEAMS.map(([v, l]) => <button key={v} type="button" disabled={disabled} aria-pressed={v === value} onClick={() => onPick(v)}>{l}</button>)}</div>;

export type StaffActions = {
  team: (e: Employee, team: StaffTeam) => Promise<unknown>;
  pin: (e: Employee, phone: string, pin: string) => Promise<unknown>;
  mark: (e: Employee, date: string, status: AttendanceStatus, note: string) => Promise<unknown>;
  remove: (e: Employee) => Promise<unknown>;
};

/** One person: today, team, their month, a new PIN, a day put right, and leaving. */
export function StaffPanel({ person, today, day, month, open, onClose, act }: { person: Employee | null; /** Today's record. */ today: AttendanceRecord | undefined; day: string; /** This month's days; null while loading, "failed" when they could not load. */ month: AttendanceRecord[] | "failed" | null; open: boolean; onClose: () => void; act: StaffActions }) {
  const { busy, said, run } = useSaving();
  const [phone, setPhone] = useState(person?.phoneKey ?? mobileKey(person?.phone) ?? "");
  const [pin, setPin] = useState("");
  const [date, setDate] = useState(day);
  const [status, setStatus] = useState<AttendanceStatus>("PRESENT");
  const [note, setNote] = useState("");
  const [sure, setSure] = useState(false);
  if (!person) return null;
  const e = person;
  const key = mobileKey(phone);
  const days = Array.isArray(month) ? [...month].sort((a, b) => b.date.localeCompare(a.date)) : [];
  const worked = days.filter((r) => r.status === "PRESENT").length + days.filter((r) => r.status === "HALF_DAY").length / 2;
  const longest = Math.max(1, ...days.slice(0, 6).map((r) => minutesWorked(r)));
  const at = shiftNow(today);
  return (
    <SidePanel open={open} title={e.name} sub={today?.checkInAt ? `${SHIFT_NOW_LABEL[at]}, since ${formatTime(today.checkInAt)}` : SHIFT_NOW_LABEL[at]} onClose={() => { setSure(false); onClose(); }}>
      <Reach phone={e.phoneKey ? `+91${e.phoneKey}` : e.phone} name={e.name} />
      <Said said={said} />
      <Sec title="Team"><TeamPick value={e.team ?? "both"} disabled={busy} onPick={(t) => void run(() => act.team(e, t), t === "both" ? "They see the whole floor first." : `They see ${STAFF_TEAM_LABEL[t]} first.`)} /></Sec>
      <Sec title="This month" end={days.length ? <span className="of-soft">{`${worked} ${worked === 1 ? "day" : "days"}`}</span> : undefined}>
        {month === null ? <p role="status" className="of-soft">Loading</p>
          : month === "failed" ? <Note title="Their days could not load">Close and open again.</Note>
          : days.length ? <div className="of-card">{days.slice(0, 6).map((r) => { const m = minutesWorked(r); return <div key={r.id} className="of-way"><span>{formatDayLong(r.date)}</span><b>{m ? hoursText(m) : DAY_WORD[r.status]}</b><u><i style={{ transform: `scaleX(${m / longest})` }} /></u></div>; })}</div>
          : <Note title="No days yet this month" />}
      </Sec>
      <Sec title={e.pinSet ? "New PIN" : "Set a PIN"}>
        <form className="of-card of-answer" onSubmit={(ev) => { ev.preventDefault(); if (key && pinOk(pin)) void run(() => act.pin(e, key, pin), "Saved. Tell them the PIN yourself. They sign in again with it.").then((ok) => { if (ok) setPin(""); }); }}>
          <div className="of-price-time">
            <input className="of-field" type="tel" inputMode="numeric" aria-label={`Mobile for ${e.name}`} placeholder="Mobile" disabled={busy} value={phone} onChange={(ev) => setPhone(ev.target.value)} />
            <Pin value={pin} label={`New PIN for ${e.name}`} disabled={busy} onChange={setPin} />
          </div>
          <button type="submit" className="of-go" disabled={busy || !key || !pinOk(pin)}>Save the PIN</button>
        </form>
      </Sec>
      <Sec title="Put a day right">
        <form className="of-card of-answer" onSubmit={(ev) => { ev.preventDefault(); void run(() => act.mark(e, date, status, note.trim()), "Saved. Check-in times stay as they were.").then((ok) => { if (ok) setNote(""); }); }}>
          <div className="of-price-time">
            <input className="of-field" type="date" aria-label="Day" max={day} disabled={busy} value={date} onChange={(ev) => setDate(ev.target.value)} />
            <select className="of-field" aria-label="What kind of day" disabled={busy} value={status} onChange={(ev) => setStatus(ev.target.value as AttendanceStatus)}>{DAYS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          </div>
          <input className="of-field" aria-label="Note" placeholder="Note, if any" maxLength={300} disabled={busy} value={note} onChange={(ev) => setNote(ev.target.value)} />
          <button type="submit" className="of-go" disabled={busy || !date}>Save the day</button>
        </form>
      </Sec>
      <Rows>
        {sure ? <Row onPress={() => { if (!busy) void run(() => act.remove(e), `${e.name} can no longer sign in.`).then((ok) => { setSure(false); if (ok) onClose(); }); }} title={`Remove ${e.name}?`} sub="They cannot sign in after this" end={busy ? "Saving" : "Yes, remove"} tone="late" />
          : <Row onPress={() => setSure(true)} title="Left the team" sub="Stops their sign-in" end="Remove" />}
      </Rows>
    </SidePanel>
  );
}

export function AddStaffPanel({ open, onClose, onAdd }: { open: boolean; onClose: () => void; onAdd: (i: { name: string; phone: string; team: StaffTeam; pin: string }) => Promise<unknown> }) {
  const { busy, said, run } = useSaving();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [team, setTeam] = useState<StaffTeam>("both");
  const [pin, setPin] = useState("");
  const key = mobileKey(phone);
  const ready = name.trim().length >= 2 && key !== null && pinOk(pin);
  return (
    <SidePanel open={open} title="Add someone" sub="They sign in to the Team app" onClose={onClose}>
      <form className="of-write" onSubmit={(ev) => { ev.preventDefault(); if (!ready || !key) return; void run(() => onAdd({ name: name.trim(), phone: key, team, pin }), `${name.trim()} is added. Tell them the PIN yourself.`).then((ok) => { if (ok) { setName(""); setPhone(""); setTeam("both"); setPin(""); } }); }}>
        <input className="of-field" aria-label="Name" placeholder="Name" autoComplete="off" disabled={busy} value={name} onChange={(e) => setName(e.target.value)} />
        <div className="of-price-time">
          <input className="of-field" type="tel" inputMode="numeric" aria-label="Mobile" placeholder="Mobile" autoComplete="off" disabled={busy} value={phone} onChange={(e) => setPhone(e.target.value)} />
          <Pin value={pin} label="PIN" disabled={busy} onChange={setPin} />
        </div>
        <TeamPick value={team} disabled={busy} onPick={setTeam} />
        <Said said={said} />
        <button type="submit" className="of-go" disabled={busy || !ready}>{busy ? "Saving" : "Add them"}</button>
        <p className="of-soft">Five wrong PINs lock it for 15 minutes. A new PIN opens it.</p>
      </form>
    </SidePanel>
  );
}
