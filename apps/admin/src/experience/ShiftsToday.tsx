"use client";
// Staff page "Today": four counts and one row per person on the roster.
import Link from "next/link";
import { STAFF_TEAM_LABEL, type AttendanceRecord, type Employee } from "@autodeck/core";
import { formatTime } from "../lib/format";
import { hoursText, minutesWorked, shiftNow, SHIFT_NOW_LABEL, type ShiftNow } from "./shifts-today";

export function ShiftsToday(p: {
  staff: Employee[];
  records: AttendanceRecord[] | null;
  carsByEmployee: Record<string, number>;
}) {
  const people = p.staff.filter((s) => s.active !== false && s.role === "studio");
  if (people.length === 0) return null;
  const rec = new Map((p.records ?? []).map((r) => [r.employeeId, r]));
  const rows = people.map((e) => ({ e, r: rec.get(e.id), now: shiftNow(rec.get(e.id)) }));
  const count = (k: ShiftNow) => rows.filter((x) => x.now === k).length;
  const onBreak = rows.filter((x) => x.now === "break");
  const off = rows.filter((x) => x.now === "off");
  const order: Record<ShiftNow, number> = { working: 0, break: 1, not_in: 2, left: 3, off: 4 };
  rows.sort((a, b) => order[a.now] - order[b.now] || a.e.name.localeCompare(b.e.name));
  const first = (n: string) => n.split(/\s+/)[0] || n;

  return (
    <section className="ax-shifts" aria-label="Staff today">
      <div className="ax-rep-tiles">
        <div className="ax-rep-tile"><span className="ax-rep-k">On shift now</span><span className="ax-rep-v">{count("working") + count("break")}</span><span className="ax-rep-s">of {people.length} staff</span></div>
        <div className="ax-rep-tile"><span className="ax-rep-k">On a break</span><span className="ax-rep-v">{onBreak.length}</span><span className="ax-rep-s">{onBreak.length ? onBreak.map((x) => first(x.e.name)).join(", ") : "No one"}</span></div>
        <div className="ax-rep-tile"><span className="ax-rep-k">Off today</span><span className="ax-rep-v">{off.length}</span><span className="ax-rep-s">{off.length ? off.map((x) => first(x.e.name)).join(", ") : "No one"}</span></div>
        <div className="ax-rep-tile"><span className="ax-rep-k">Not in yet</span><span className="ax-rep-v">{count("not_in")}</span><span className="ax-rep-s">{count("left") ? `${count("left")} gone home` : "Today"}</span></div>
      </div>
      {p.records === null ? (
        <p className="ax-note" role="alert">Today&apos;s shifts could not load. Refresh to try again.</p>
      ) : (
        <div className="ax-panel ax-shifts-panel">
          <div className="ax-shifts-top"><h2 className="ax-close-h">Today</h2><Link href="/attendance" className="ax-shifts-link">Mark attendance</Link></div>
          <div className="ax-week-scroll">
            <table className="ax-shifts-table">
              <thead><tr><th scope="col">Name</th><th scope="col" className="ax-shifts-wide">Team</th><th scope="col" className="ax-shifts-wide">In</th><th scope="col">Hours</th><th scope="col" className="ax-shifts-wide">Cars today</th><th scope="col">Now</th></tr></thead>
              <tbody>
                {rows.map(({ e, r, now }) => (
                  <tr key={e.id}>
                    <th scope="row">{e.name}</th>
                    <td className="ax-shifts-wide">{e.team && e.team !== "both" ? STAFF_TEAM_LABEL[e.team] : "Both"}</td>
                    <td className="ax-shifts-wide">{r?.checkInAt ? formatTime(r.checkInAt) : ""}</td>
                    <td>{r?.checkInAt ? hoursText(minutesWorked(r)) : ""}</td>
                    <td className="ax-shifts-wide">{p.carsByEmployee[e.id] ?? 0}</td>
                    <td><span className={`ax-shift-tag is-${now}`}>{SHIFT_NOW_LABEL[now]}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
