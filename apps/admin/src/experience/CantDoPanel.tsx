"use client";

// "We can't do these": a closed day, a power cut, a bay that broke. Pick the cars, and one tap asks every customer for a new time.
import { useEffect, useState } from "react";
import { Note, Row, Rows, Tick } from "./office-kit";
import { SidePanel } from "./SidePanel";

export interface CantDoCar { bookingId: string; car: string; sub: string }

export function CantDoPanel({ open, dayLabel, cars, onClose, ask }: { open: boolean; dayLabel: string; cars: CantDoCar[]; onClose: () => void; ask: (ids: string[]) => Promise<{ asked: string[]; left: { bookingId: string; why: string }[] }> }) {
  const [off, setOff] = useState<ReadonlySet<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ asked: number; left: string[] } | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => { if (open) { setOff(new Set()); setSaid(null); setFailed(false); } }, [open, dayLabel]);
  const picked = cars.filter((c) => !off.has(c.bookingId)).map((c) => c.bookingId);

  async function send() {
    if (busy || !picked.length) return;
    setBusy(true); setFailed(false);
    const names = new Map(cars.map((c) => [c.bookingId, c.car]));
    try { const r = await ask(picked); setSaid({ asked: r.asked.length, left: r.left.map((l) => `${names.get(l.bookingId) ?? "A car"}: ${l.why}`) }); }
    catch { setFailed(true); }
    finally { setBusy(false); }
  }

  return (
    <SidePanel open={open} title="We can’t do these" sub={dayLabel} onClose={onClose}
      {...(!said && cars.length ? { foot: <button type="button" className="of-go" disabled={busy || !picked.length} onClick={() => void send()}>{busy ? "Asking" : `Ask ${picked.length === 1 ? "1 customer" : `${picked.length} customers`} for a new time`}</button> } : {})}>
      {said ? (
        <>
          <Note title={said.asked === 1 ? "1 customer is asked" : `${said.asked} customers are asked`}>They pick a new time, or cancel and get everything back. Those without the app are in Today, under customers to tell.</Note>
          {said.left.length ? <Note title="Not changed">{said.left.join(". ")}.</Note> : null}
          <Rows><Row href="/studio" title="Closed all day?" sub="Add a day off, so nobody books it again" end="Open" /></Rows>
        </>
      ) : !cars.length ? <Note title="No cars to move">Nobody is booked, or every car is already here.</Note> : (
        <>
          <p className="of-soft">Their booking and what they paid stay safe. The bays open up for others at once.</p>
          <div className="of-card of-rows">
            {cars.map((c) => (
              <div key={c.bookingId} className="of-row">
                <Tick on={!off.has(c.bookingId)} label={`${c.car}, ${c.sub}`} disabled={busy} onChange={(on) => setOff((was) => { const next = new Set(was); if (on) next.delete(c.bookingId); else next.add(c.bookingId); return next; })} />
              </div>
            ))}
          </div>
          {failed ? <p role="alert" className="of-error">Nothing was sent. Check your internet and try again.</p> : null}
        </>
      )}
    </SidePanel>
  );
}
