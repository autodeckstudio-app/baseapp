"use client";
// Bookings week grid: days across, time windows down, cars planned against the window limit.
// A cell opens the Cars board on that day, where the cars are listed.
import Link from "next/link";
import { useEffect, useState } from "react";
import { VISIT_WINDOW_CAP, VISIT_WINDOWS, type StudioConfig, type VisitWindow } from "@autodeck/core";
import { getExpectedVisits } from "../lib/office-queues";
import { getStudioConfig } from "../lib/studio-service";
import { shiftDay } from "../lib/format";
import { countByWindow, sundayNote, weekLabel, windowCell, WINDOW_ROW_LABEL } from "./week-windows";

const DAYS = 7;
const Chevron = ({ back }: { back?: boolean }) => (
  <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d={back ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"} /></svg>
);
const head = (day: string) => {
  const d = new Date(`${day}T12:00:00Z`);
  return { name: d.toLocaleDateString("en-IN", { weekday: "short", timeZone: "UTC" }), num: d.getUTCDate() };
};

export function WeekWindows({ studioId, today }: { studioId: string; today: string }) {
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
    <section className="ax-week" aria-label="Cars planned this week">
      <div className="ax-week-top">
        <p className="ax-label">{weekLabel(days[0]!, days[DAYS - 1]!)}</p>
        <div className="ax-week-nav">
          <button type="button" aria-label="Previous week" disabled={start <= today} onClick={() => setStart(shiftDay(start, -DAYS))}><Chevron back /></button>
          <button type="button" aria-label="Next week" onClick={() => setStart(shiftDay(start, DAYS))}><Chevron /></button>
        </div>
      </div>
      {failed ? (
        <p className="ax-note" role="alert">Planned cars could not load. Refresh to try again.</p>
      ) : (
        <div className="ax-week-scroll">
          <table className="ax-week-grid">
            <thead>
              <tr>
                <th scope="col"><span className="ax-sr">Window</span></th>
                {days.map((d) => {
                  const h = head(d);
                  return <th key={d} scope="col" className={d === today ? "is-today" : undefined}>{h.name} <b>{h.num}</b></th>;
                })}
              </tr>
            </thead>
            <tbody>
              {VISIT_WINDOWS.map((w) => (
                <tr key={w}>
                  <th scope="row">{WINDOW_ROW_LABEL[w]}</th>
                  {days.map((d) => {
                    if (!counts) return <td key={d}><span className="ax-week-cell is-loading" aria-hidden>…</span></td>;
                    const cell = windowCell({ day: d, window: w, today, count: counts[d]?.[w] ?? 0, operatingHours: cfg?.operatingHours ?? [], holidays: cfg?.holidays ?? [] });
                    return (
                      <td key={d}>
                        {cell.tone === "closed" ? (
                          <span className="ax-week-cell is-closed">{cell.text}</span>
                        ) : (
                          <Link className={`ax-week-cell is-${cell.tone}`} href={`/jobs?day=${d}`} aria-label={`${head(d).name} ${head(d).num}, ${WINDOW_ROW_LABEL[w]}: ${cell.text}`}>{cell.text}</Link>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="ax-note">
        Up to {VISIT_WINDOW_CAP} cars a window. Click a window to see the cars.
        {sundayNote(cfg?.operatingHours ?? [])}
      </p>
    </section>
  );
}
