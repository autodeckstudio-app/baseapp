"use client";

// Studio: open hours, days off, bays, and who changed what. New bookings follow what is saved here.
import { useEffect, useState } from "react";
import type { AuditLog, Bay, BayType, OperatingHours, StudioConfig } from "@autodeck/core";
import { formatDayLong } from "../lib/format";
import { ChangeRows } from "./AuditView";
import { Named, Note, Row, Rows, Sec, Tick } from "./office-kit";
import { SidePanel } from "./SidePanel";
import { Said, useSaving } from "./use-saving";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const BAY_NAME: Record<BayType, string> = { wash: "Wash", protection: "Protection", general: "Garage" };
/** Monday first, like a shop week. */
const WEEK = [1, 2, 3, 4, 5, 6, 0];
const allDay = (h: OperatingHours) => h.open === "00:00" && h.close >= "23:59";
const clock = (hm: string) => { const [h = 0, m = 0] = hm.split(":").map(Number); return `${h % 12 || 12}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "am" : "pm"}`; };

export function hoursProblem(hours: OperatingHours[]): string | null {
  for (const h of hours) {
    if (h.closed) continue;
    if (!/^\d{2}:\d{2}$/.test(h.open) || !/^\d{2}:\d{2}$/.test(h.close)) return `Set both times for ${DAYS[h.dayOfWeek]}.`;
    if (h.close <= h.open) return `${DAYS[h.dayOfWeek]} closes before it opens.`;
  }
  return null;
}

export type StudioOpen = "hours" | "off" | "bay" | "rules" | "name" | "bill" | "office";
export type Names = Record<string, string>;

export function StudioView(p: { config: StudioConfig | null; error: string | null; changes: AuditLog[] | null; who: Names; labels: Names; onOpen: (o: StudioOpen) => void; onBay: (id: string) => void }) {
  const c = p.config;
  return (
    <div className="of-page">
      <h1 className="of-only-read">Studio</h1>
      {p.error ? <p className="of-error" role="alert">{p.error}</p> : null}
      {!c ? (p.error ? null : <p className="of-soft" role="status">Loading</p>) : (
        <div className="of-pages">
          <Sec title="Open hours" end={<button type="button" className="of-link" onClick={() => p.onOpen("hours")}>Change</button>}>
            <Rows>{WEEK.map((d) => { const h = c.operatingHours.find((x) => x.dayOfWeek === d); return h ? <Row key={d} title={DAYS[d] ?? ""} end={h.closed ? "Closed" : allDay(h) ? "All day" : `${clock(h.open)} to ${clock(h.close)}`} tone={h.closed ? "late" : "plain"} /> : null; })}</Rows>
          </Sec>
          <div className="of-stack">
            <Sec title="Days off" end={<button type="button" className="of-link" aria-label="Add a day off" onClick={() => p.onOpen("off")}>Add</button>}>
              {c.holidays.length ? <Rows>{[...c.holidays].sort().map((d) => <Row key={d} onPress={() => p.onOpen("off")} title={formatDayLong(d)} end="Closed" tone="late" />)}</Rows> : <Note title="None coming up" />}
            </Sec>
            <Sec title="Bays" end={<button type="button" className="of-link" aria-label="Add a bay" onClick={() => p.onOpen("bay")}>Add</button>}>
              <Rows>{c.bays.map((b) => <Row key={b.id} onPress={() => p.onBay(b.id)} title={b.name} sub={BAY_NAME[b.bayType]} end={b.active ? "In use" : "Not in use"} tone={b.active ? "plain" : "late"} />)}</Rows>
            </Sec>
            <Rows>
              <Row onPress={() => p.onOpen("rules")} title="Booking rules" sub="Moving, cancelling, orders and prices" end="Open" />
              <Row onPress={() => p.onOpen("name")} title="Studio name" sub={c.name} end="Change" />
              <Row onPress={() => p.onOpen("bill")} title="Name and address on bills" sub={c.invoiceIssuer?.tradeName || "Not added yet"} end="Change" />
              <Row onPress={() => p.onOpen("office")} title="Office tools" sub="Complaint log, old records" end="Open" />
            </Rows>
          </div>
          <Sec title="Who changed what" end={<a className="of-link" href="/audit">See all</a>}>
            {!p.changes ? <p className="of-soft" role="status">Loading</p> : p.changes.length ? <ChangeRows entries={p.changes.slice(0, 7)} who={p.who} labels={p.labels} /> : <Note title="No changes yet" />}
          </Sec>
        </div>
      )}
    </div>
  );
}

export function HoursPanel({ config, open, onClose, save }: { config: StudioConfig; open: boolean; onClose: () => void; save: (hours: OperatingHours[]) => Promise<unknown> }) {
  const [hours, setHours] = useState(config.operatingHours);
  const { busy, said, run } = useSaving();
  const problem = hoursProblem(hours);
  const set = (d: number, patch: Partial<OperatingHours>) => setHours((all) => all.map((h) => (h.dayOfWeek === d ? { ...h, ...patch } : h)));
  return (
    <SidePanel open={open} title="Open hours" sub="New bookings follow these" onClose={onClose} foot={<button type="button" className="of-go" disabled={busy || !!problem} onClick={() => void run(() => save(hours), "Saved. New bookings follow these hours.")}>{busy ? "Saving" : "Save hours"}</button>}>
      <Rows>{WEEK.map((d) => {
        const h = hours.find((x) => x.dayOfWeek === d);
        return h ? (
          <div key={d} className="of-row of-day">
            <Tick on={!h.closed} label={DAYS[d] ?? ""} disabled={busy} onChange={(on) => set(d, { closed: !on })} />
            {h.closed ? <em data-tone="late">Closed</em> : <span><input type="time" className="of-field" aria-label={`${DAYS[d]} opens`} disabled={busy} value={h.open} onChange={(e) => set(d, { open: e.target.value })} /><input type="time" className="of-field" aria-label={`${DAYS[d]} closes`} disabled={busy} value={h.close} onChange={(e) => set(d, { close: e.target.value })} /></span>}
          </div>
        ) : null;
      })}</Rows>
      {problem ? <p className="of-soft" role="status">{problem}</p> : null}
      <Said said={said} />
    </SidePanel>
  );
}

export function DaysOffPanel({ days, open, onClose, add, remove, booked }: { days: string[]; open: boolean; onClose: () => void; booked: (day: string) => Promise<number>; add: (day: string) => Promise<unknown>; remove: (day: string) => Promise<unknown> }) {
  const [day, setDay] = useState("");
  const [added, setAdded] = useState<string | null>(null);
  const [cars, setCars] = useState<number | null>(null);
  const { busy, said, run } = useSaving();
  const asked = day || added;
  useEffect(() => {
    setCars(null);
    if (!asked) return;
    let alive = true;
    booked(asked).then((n) => { if (alive) setCars(n); }, () => undefined);
    return () => { alive = false; };
    // Only a new day asks again; the caller passes a fresh function each time it draws.
  }, [asked]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <SidePanel open={open} title="Days off" sub="Nobody can book on these" onClose={onClose}>
      <form className="of-write of-write--wide" onSubmit={(e) => { e.preventDefault(); if (day && !busy) void run(() => add(day), "Added. Nobody new can book that day.").then((ok) => { if (ok) { setAdded(day); setDay(""); } }); }}>
        <Named name="Closed on"><input type="date" className="of-field" disabled={busy} value={day} onChange={(e) => setDay(e.target.value)} /></Named>
        {asked && cars === 0 ? <p className="of-soft" role="status">No cars are booked that day.</p> : null}
        <button type="submit" className="of-go" disabled={busy || !day || days.includes(day)}>{busy ? "Saving" : "Add this day"}</button>
        <Said said={said} />
      </form>
      {asked && cars ? <Rows><Row href={`/jobs?day=${asked}&move=1`} title={`${cars} ${cars === 1 ? "car is" : "cars are"} booked that day`} sub="Give them a new time" end="Open" /></Rows> : null}
      {days.length ? <Rows>{[...days].sort().map((d) => <Row key={d} onPress={() => { if (!busy) void run(() => remove(d), "Open again that day."); }} title={formatDayLong(d)} end="Open again" />)}</Rows> : null}
    </SidePanel>
  );
}

export function BayPanel({ bay, open, onClose, save }: { bay: Bay | null; open: boolean; onClose: () => void; save: (b: { bayId?: string; name: string; bayType: BayType; active: boolean }) => Promise<unknown> }) {
  const [name, setName] = useState(bay?.name ?? "");
  const [type, setType] = useState<BayType>(bay?.bayType ?? "wash");
  const { busy, said, run } = useSaving();
  const same = !!bay && name.trim() === bay.name && type === bay.bayType;
  return (
    <SidePanel open={open} title={bay ? bay.name : "New bay"} sub={bay ? (bay.active ? "In use" : "Not in use") : "In the studio"} onClose={onClose}
      foot={<button type="button" className="of-go" disabled={busy || !name.trim() || same} onClick={() => void run(() => save({ ...(bay ? { bayId: bay.id } : {}), name: name.trim(), bayType: type, active: bay?.active ?? true }), "Saved.").then((ok) => { if (ok && !bay) onClose(); })}>{busy ? "Saving" : bay ? "Save changes" : "Add the bay"}</button>}>
      <Named name="Name"><input className="of-field" maxLength={100} disabled={busy} value={name} placeholder="Wash 3" onChange={(e) => setName(e.target.value)} /></Named>
      <Sec title="Used for"><div className="of-seg of-seg--wide" role="group" aria-label="Used for">{(Object.keys(BAY_NAME) as BayType[]).map((t) => <button key={t} type="button" disabled={busy} aria-pressed={type === t} onClick={() => setType(t)}>{BAY_NAME[t]}</button>)}</div></Sec>
      <Said said={said} />
      {bay ? <Rows><Row onPress={() => { if (!busy) void run(() => save({ bayId: bay.id, name: bay.name, bayType: bay.bayType, active: !bay.active }), bay.active ? "Out of use. No car is sent there." : "Back in use."); }} title={bay.active ? "Take it out of use" : "Put it back in use"} end={bay.active ? "Take out" : "Put back"} /></Rows> : null}
    </SidePanel>
  );
}

export function StudioNamePanel({ name: was, open, onClose, save }: { name: string; open: boolean; onClose: () => void; save: (name: string) => Promise<unknown> }) {
  const [name, setName] = useState(was);
  const { busy, said, run } = useSaving();
  return (
    <SidePanel open={open} title="Studio name" onClose={onClose}>
      <form className="of-write of-write--wide" onSubmit={(e) => { e.preventDefault(); if (name.trim() && !busy) void run(() => save(name.trim()), "Saved."); }}>
        <input className="of-field" aria-label="Studio name" maxLength={100} disabled={busy} value={name} onChange={(e) => setName(e.target.value)} />
        <button type="submit" className="of-go" disabled={busy || !name.trim() || name.trim() === was}>{busy ? "Saving" : "Save"}</button>
        <Said said={said} />
      </form>
    </SidePanel>
  );
}
