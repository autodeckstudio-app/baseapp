"use client";

// The office gives each part that needed a check its price and its time. The server adds everything up and sends it.
import { useState } from "react";
import type { VisitIntakeRead } from "@autodeck/core";
import { manageVisitIntake, offerVisitIntake } from "../lib/visit-intake-service";

/** Working time inside studio hours, so a full day is ten hours, not twenty-four. */
export const WORK_TIMES = [[30, "30 minutes"], [60, "1 hour"], [120, "2 hours"], [180, "3 hours"], [300, "Half a day"], [600, "1 day"], [1200, "2 days"], [1800, "3 days"], [3000, "5 days"]] as const;
const problemOf = (e: unknown) => (e instanceof Error && e.message ? e.message : "That was not saved. Refresh and try again.");

export function WritePrice({ intake, over, onSent }: { intake: VisitIntakeRead; /** The last price ran out: the same one can go again. */ over: boolean; onSent: (next: VisitIntakeRead) => void }) {
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [times, setTimes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const lines = intake.lines.filter((l) => l.priceKind === "quote");
  async function run(send: () => Promise<VisitIntakeRead>) {
    setBusy(true); setProblem("");
    try { onSent(await send()); } catch (e) { setProblem(problemOf(e)); } finally { setBusy(false); }
  }
  function offer() {
    const priced = lines.map((l) => ({ lineId: l.id, text: (prices[l.id] ?? "").replace(/[,\s]/g, ""), workingMinutes: Number(times[l.id] ?? 0) }));
    if (priced.some((p) => !/^\d{1,8}(\.\d{1,2})?$/.test(p.text) || Number(p.text) <= 0)) { setProblem("Write the price in rupees."); return; }
    if (priced.some((p) => !p.workingMinutes)) { setProblem("Choose how long the work takes."); return; }
    void run(() => offerVisitIntake({ intakeId: intake.id, expectedRevision: intake.revision, quoteBases: priced.map((p) => ({ lineId: p.lineId, basePricePaise: Math.round(Number(p.text) * 100), workingMinutes: p.workingMinutes })) }));
  }
  if (over) return (
    <div className="of-write">
      <button type="button" className="of-go" disabled={busy} onClick={() => void run(() => manageVisitIntake({ intakeId: intake.id, expectedRevision: intake.revision, action: "reoffer" }))}>{busy ? "Sending" : "Send the price again"}</button>
      {problem ? <p role="alert" className="of-error">{problem}</p> : null}
    </div>
  );
  return (
    <form className="of-write" onSubmit={(e) => { e.preventDefault(); offer(); }}>
      {lines.map((l) => (
        <div key={l.id} className="of-card of-answer">
          <b>{l.name}</b>
          <div className="of-price-time">
            <input className="of-field" inputMode="decimal" aria-label={`Price for ${l.name} in rupees`} placeholder="₹ Price" disabled={busy} value={prices[l.id] ?? ""} onChange={(e) => setPrices((p) => ({ ...p, [l.id]: e.target.value }))} />
            <select className="of-field" aria-label={`Time for ${l.name}`} disabled={busy} value={times[l.id] ?? ""} onChange={(e) => setTimes((t) => ({ ...t, [l.id]: e.target.value }))}>
              <option value="">How long</option>
              {WORK_TIMES.map(([m, w]) => <option key={m} value={m}>{w}</option>)}
            </select>
          </div>
        </div>
      ))}
      {problem ? <p role="alert" className="of-error">{problem}</p> : null}
      <button type="submit" className="of-go" disabled={busy}>{busy ? "Sending" : "Send the price"}</button>
    </form>
  );
}
