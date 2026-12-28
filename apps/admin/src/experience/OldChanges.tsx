"use client";

// Changes that were saved with the old Publish button and never went live. Use them or let them go; the list ends for good.
import { Fragment, useState } from "react";
import type { Service } from "@autodeck/core";
import type { OldChange, ServiceSave } from "../lib/service-save";
import { changeWords } from "../lib/service-changes";
import { Row, Rows } from "./office-kit";
import { SidePanel } from "./SidePanel";

const plain = (name: string) => name.trim().toLowerCase();
type Seen = { c: OldChange; words: string; use: ServiceSave | null };

/** What each one would do now. Nothing to use when the menu already says it, the service is gone, or a new one would be there twice. */
export function readOldChanges(changes: OldChange[], services: Service[]): Seen[] {
  return changes.map((c) => {
    const now = services.find((s) => s.id === c.serviceId);
    if (c.serviceId && !now) return { c, words: "This service is gone", use: null };
    if (!now && services.some((s) => s.active && plain(s.name) === plain(c.payload.name))) return { c, words: "Already on the menu", use: null };
    const words = changeWords(c.payload, now);
    return words ? { c, words, use: { serviceId: c.serviceId, expectedUpdatedAt: now?.updatedAt ?? null, payload: c.payload } } : { c, words: "The menu already says this", use: null };
  });
}
/** One change for each service: the list comes newest first, and the newest wins. */
const newest = (seen: Seen[]): ServiceSave[] => {
  const taken = new Set<string>();
  return seen.flatMap(({ c, use }) => { const key = c.serviceId ?? plain(c.payload.name); if (!use || taken.has(key)) return []; taken.add(key); return [use]; });
};

export function OldChanges({ changes, services, busy, onUse, onRemove }: { changes: OldChange[]; services: Service[]; busy: boolean; onUse: (items: ServiceSave[], ids: string[], said: string) => Promise<boolean>; onRemove: (ids: string[]) => Promise<boolean> }) {
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState<string | null>(null);
  const [sure, setSure] = useState<"live" | "remove" | null>(null);
  const seen = readOldChanges(changes, services), all = newest(seen), ids = changes.map((c) => c.id);
  const title = `${changes.length} ${changes.length === 1 ? "change" : "changes"} never went live`;
  const shut = () => { setOpen(false); setAt(null); setSure(null); };
  const then = (work: Promise<boolean>) => void work.then((ok) => { if (ok) shut(); });
  return (
    <section className="of-card of-strip">
      <div><b>{title}</b><p className="of-soft">Saved before, with the old Publish button.</p></div>
      <button type="button" className="of-btn" onClick={() => setOpen(true)}>See them</button>
      <SidePanel open={open} title={title} sub="Customers do not see these" onClose={shut}
        foot={sure === "live" ? <button type="button" className="of-go" disabled={busy} onClick={() => then(onUse(all, ids, `${all.length} saved and live.`))}>{busy ? "Saving" : `Yes, put ${all.length} live`}</button>
          : sure === "remove" ? <button type="button" className="of-go" disabled={busy} onClick={() => then(onRemove(ids))}>{busy ? "Saving" : `Yes, remove all ${ids.length}`}</button>
          : <><button type="button" className="of-btn" disabled={busy} onClick={() => setSure("remove")}>Remove all</button><button type="button" className="of-go" disabled={busy || !all.length} onClick={() => setSure("live")}>Put all live</button></>}>
        <Rows>{seen.map(({ c, words, use }) => (
          <Fragment key={c.id}>
            <Row onPress={() => { setAt(at === c.id ? null : c.id); setSure(null); }} title={c.payload.name} sub={words} />
            {at === c.id ? <div className="of-btns of-answer">
              <button type="button" className="of-btn" disabled={busy} onClick={() => void onRemove([c.id])}>Remove</button>
              {use ? <button type="button" className="of-btn" disabled={busy} onClick={() => void onUse([use], [c.id], `${c.payload.name} is saved and live.`)}>Put it live</button> : null}
            </div> : null}
          </Fragment>
        ))}</Rows>
      </SidePanel>
    </section>
  );
}
