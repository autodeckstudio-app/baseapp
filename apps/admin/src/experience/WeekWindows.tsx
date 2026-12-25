"use client";
// Bookings week grid: days down, time windows across, cars planned in each.
// A cell opens the Cars board on that day, where the cars are listed.
import Link from "next/link";
import { useEffect, useState } from "react";
import { VISIT_WINDOWS, type Booking, type StudioConfig, type VisitWindow } from "@autodeck/core";
import { getExpectedVisits } from "../lib/office-queues";
import { getStudioConfig } from "../lib/studio-service";
import { shiftDay } from "../lib/format";
import { Sec } from "./office-kit";
import { OfficeIcon } from "./OfficeIcon";
import { bookedByWindow, countByWindow, sundayNote, weekLabel, windowCell, WINDOW_ROW_LABEL } from "./week-windows";

const DAYS = 7;
const head = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", timeZone: "UTC" });

export function WeekWindows({ studioId, today, bookings }: { studioId: string; today: string; bookings: Booking[] }) {
  const [start, setStart] = useState(today);
  const [cfg, setCfg] = useState<StudioConfig | null>(null);
  const [counts, setCounts] = useState<Record<string, Record<VisitWindow, number>> | null>(null);
  const [failed, setFailed] = useState(false);
  const days = Array.from({ length: DAYS }, (_, i) => shiftDay(start, i));

  useEffect(() => {
    let alive = true;
    getStudioConfig(studioId).then((c) => alive && setCfg(c), () => undefined);
    return () => { alive = false; };
  }, [studioId]);

  useEffect(() => {
    let alive = true;
    setCounts(null); setFailed(false);
    const list = Array.from({ length: DAYS }, (_, i) => shiftDay(start, i));
    // One day at a time: every call counts against the same per-user limit in one server
    // transaction, so seven calls at once queue on that record and can time out.
    (async () => { const out = []; for (const d of list) out.push(await getExpectedVisits(studioId, d)); return out; })().then(
      (res) => alive && setCounts(Object.fromEntries(res.map((r, i) => [list[i]!, countByWindow(r.requests)]))),
      () => alive && setFailed(true),
    );
    return () => { alive = false; };
  }, [studioId, start]);

  return (
    <Sec title="Cars by day" end={<span className="of-week-nav">
      <button type="button" className="of-round" aria-label="Previous week" disabled={start <= today} onClick={() => setStart(shiftDay(start, -DAYS))}><OfficeIcon name="back" size={18} /></button>
      <button type="button" className="of-round" aria-label="Next week" onClick={() => setStart(shiftDay(start, DAYS))}><OfficeIcon name="next" size={18} /></button>
    </span>}>
      {failed ? <p className="of-error" role="alert">Planned cars could not load. Refresh to try again.</p> : (
        <div className="of-card of-week">
          <table>
            <thead><tr><th scope="col">{weekLabel(days[0] ?? start, days[DAYS - 1] ?? start)}</th>{VISIT_WINDOWS.map((w) => <th key={w} scope="col">{WINDOW_ROW_LABEL[w].split(",")[0]}<small>{WINDOW_ROW_LABEL[w].split(", ")[1]}</small></th>)}</tr></thead>
            <tbody>
              {days.map((d) => (
                <tr key={d} data-today={d === today || undefined}>
                  <th scope="row">{d === today ? "Today" : head(d)}</th>
                  {VISIT_WINDOWS.map((w) => {
                    const booked = bookedByWindow(bookings, d)[w];
                    if (!counts) return <td key={w}><span aria-hidden="true">…</span></td>;
                    const cell = windowCell({ day: d, window: w, today, count: booked + (counts[d]?.[w] ?? 0), operatingHours: cfg?.operatingHours ?? [], holidays: cfg?.holidays ?? [] });
                    return <td key={w}>{cell.tone === "closed" ? <span>{cell.text}</span> : <Link data-tone={cell.tone} href={`/jobs?day=${d}`} aria-label={`${head(d)}, ${WINDOW_ROW_LABEL[w]}: ${cell.text}`}>{cell.text}</Link>}</td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {sundayNote(cfg?.operatingHours ?? []) ? <p className="of-soft">{sundayNote(cfg?.operatingHours ?? []).trim()}</p> : null}
    </Sec>
  );
}
