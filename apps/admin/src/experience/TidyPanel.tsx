"use client";

// Today, Clear old ones: everything a customer sent that still waits, by name. Tick what was a test or is too old, and it
// all goes at once. Money and cars in the studio are never in this list.
import { useEffect, useState } from "react";
import { waitingPick, type WaitingRecord } from "../lib/customer-records";
import { formatDate } from "../lib/format";
import { getWaitingRecords, takeOut } from "../lib/test-records-service";
import { Note } from "./office-kit";
import { SidePanel } from "./SidePanel";
import { Said, useSaving } from "./use-saving";

const keyOf = (x: WaitingRecord) => `${x.kind}:${x.vehicleId ?? ""}:${x.id}`;

export function TidyPanel({ open, onClose, load = getWaitingRecords, remove = takeOut }: { open: boolean; onClose: () => void; load?: () => Promise<WaitingRecord[]>; remove?: typeof takeOut }) {
  const [items, setItems] = useState<WaitingRecord[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const { busy, said, run } = useSaving();
  const read = () => load().then((all) => { setItems(all); setFailed(false); setTicked(new Set(all.filter((x) => x.gone).map(keyOf))); }, () => setFailed(true));
  useEffect(() => { if (open) void read(); }, [open]);
  const all = items ?? [], some = all.filter((x) => ticked.has(keyOf(x))), every = !!all.length && some.length === all.length;
  const tick = (k: string) => setTicked((old) => { const next = new Set(old); if (!next.delete(k)) next.add(k); return next; });
  return (
    <SidePanel open={open} title="Clear old ones" sub="Tick what you do not need" onClose={onClose}
      foot={all.length ? <button type="button" className="of-go" disabled={busy || !some.length} onClick={() => void run(() => remove(waitingPick(some)), "Removed. Customers, All records brings them back.").then((ok) => { if (ok) void read(); })}>{busy ? "Removing" : some.length ? `Remove ${some.length}` : "Remove"}</button> : null}>
      <Said said={said} />
      {failed ? <p className="of-error" role="alert">The list could not load. Close it and try again.</p> : !items ? <p className="of-soft" role="status">Loading</p> : !all.length ? <Note title="Nothing left to clear" /> : (
        <>
          <button type="button" className="of-link of-link--start" onClick={() => setTicked(every ? new Set() : new Set(all.map(keyOf)))}>{every ? "Tick none" : "Tick all"}</button>
          <div className="of-card of-rows">{all.map((x) => (
            <label key={keyOf(x)} className="of-row of-row--tick"><input type="checkbox" checked={ticked.has(keyOf(x))} disabled={busy} onChange={() => tick(keyOf(x))} /><span className="of-row-in"><b>{x.title}</b><small>{x.sub}</small></span>{x.at ? <em data-tone="plain">{formatDate(x.at)}</em> : null}</label>
          ))}</div>
        </>
      )}
    </SidePanel>
  );
}
