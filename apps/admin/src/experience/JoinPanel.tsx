"use client";

// One person saved twice: seen side by side, joined with one tap, or marked as two people. Joining can be undone under
// All records. The server decides which record stays and says why two cannot become one.
import { useEffect, useMemo, useState } from "react";
import type { Customer, SamePair } from "@autodeck/core";
import type { JoinPlan } from "../lib/customer-records";
import { customerMatches, type plateIndex } from "../lib/customer-search";
import type { Person } from "../lib/office-people";
import { formatDate } from "../lib/format";
import { Note, Row, Rows, Sec } from "./office-kit";
import { SidePanel } from "./SidePanel";
import { Said, useSaving } from "./use-saving";

const FIRST = 4;
const nameOf = (c: Pick<Customer, "name">) => c.name || "No name yet";

/** Above the list on Customers, only while someone is saved twice. */
export function SamePeopleRows({ pairs, onOpen }: { pairs: SamePair<Customer>[]; onOpen: (a: string, b: string) => void }) {
  const [all, setAll] = useState(false);
  if (!pairs.length) return null;
  return (
    <Sec title="May be the same person">
      <Rows>{(all ? pairs : pairs.slice(0, FIRST)).map(({ a, b, by }) => <Row key={`${a.id}_${b.id}`} title={nameOf(a) === nameOf(b) ? nameOf(a) : `${nameOf(a)} and ${nameOf(b)}`} sub={`Same ${by}`} end="Look" tone="go" onPress={() => onOpen(a.id, b.id)} />)}</Rows>
      {!all && pairs.length > FIRST ? <button type="button" className="of-more" onClick={() => setAll(true)}>{`Show ${pairs.length - FIRST} more`}</button> : null}
    </Sec>
  );
}

export function JoinPanel({ first, second, people, plates, open, onClose, onLook, onJoin, onApart, onRemove }: {
  first: Person | null; /** Empty when Office still has to find the other record. */ second: Person | null; people: Person[]; plates: ReturnType<typeof plateIndex>; open: boolean; onClose: () => void;
  onLook: (a: string, b: string) => Promise<JoinPlan>; onJoin: (a: string, b: string, key: string) => Promise<unknown>; onApart: (a: string, b: string) => Promise<unknown>; onRemove: (id: string) => void;
}) {
  const [found, setFound] = useState<Person | null>(null);
  const [search, setSearch] = useState("");
  const [plan, setPlan] = useState<JoinPlan | null>(null);
  const [again, setAgain] = useState(0);
  const { busy, said, run } = useSaving();
  const a = first?.id ?? "", other = second ?? found, b = other?.id ?? "";
  useEffect(() => { setFound(null); setSearch(""); }, [a, open]);
  useEffect(() => {
    setPlan(null);
    if (!open || !a || !b) return undefined;
    let here = true;
    void run(async () => { const p = await onLook(a, b); if (here) setPlan(p); }, "");
    return () => { here = false; };
  }, [open, a, b, again]);
  const q = search.trim();
  const hits = useMemo(() => (q ? people.filter((x) => x.id !== a && customerMatches(x, q, plates)).slice(0, 8) : []), [people, plates, q, a]);
  if (!first) return null;
  const join = () => plan && void run(() => onJoin(a, b, plan.key), "").then((ok) => { if (ok) onClose(); });
  const apart = () => void run(() => onApart(a, b), "").then((ok) => { if (ok) onClose(); });
  const can = !!plan && !plan.stops.length;
  const side = (x: Person) => <Row key={x.id} title={x.name} sub={[x.onApp ? "App customer" : "Walk-in", x.phone, x.email || "No email", x.carLine].filter(Boolean).join(", ")} {...(plan?.stops.length ? { end: "Remove", onPress: () => onRemove(x.id) } : { end: x.addedAt ? `Since ${formatDate(x.addedAt)}` : "", tone: "plain" as const })} />;
  return (
    <SidePanel open={open} title="Same person?" sub={other ? plan && !can ? "Remove the one they do not use, or keep both." : "You can take them apart again under All records." : `Find the other record of ${first.name}`} onClose={onClose}
      foot={!other ? undefined : (
        <div className="of-pair">
          <button type="button" className={can ? "of-btn" : "of-go"} disabled={busy || !plan} onClick={apart}>{plan && !can ? "Keep both" : "Different people"}</button>
          {plan && !can ? null : <button type="button" className="of-go" disabled={busy || !can} onClick={join}>{busy && plan ? "Joining" : "Same person"}</button>}
        </div>
      )}>
      {other ? <Rows>{[first, other].map(side)}</Rows> : (
        <>
          <input className="of-field" data-first type="search" aria-label="Find the other record" placeholder="Name, phone or plate" value={search} onChange={(e) => setSearch(e.target.value)} />
          {hits.length ? <Rows>{hits.map((x) => <Row key={x.id} title={x.name} sub={[x.phone, x.carLine].filter(Boolean).join(", ")} end="This one" onPress={() => setFound(x)} />)}</Rows> : q ? <Note title="Nobody found">Try fewer letters.</Note> : null}
        </>
      )}
      {other && !plan && !said ? <p role="status" className="of-soft">Checking both records</p> : null}
      {plan?.stops.map((s) => <Note key={s} title="They cannot be joined">{s}</Note>)}
      {can && plan ? (
        <Sec title={`Moves to ${plan.keep.name}`}>
          {plan.counts.length ? <Rows>{plan.counts.map((c) => <Row key={c.what} title={c.what} end={String(c.n)} tone="plain" />)}</Rows> : <p className="of-soft">Only their contact details. There is nothing else to move.</p>}
        </Sec>
      ) : null}
      <Said said={said?.ok ? null : said} />
      {said && !said.ok ? <button type="button" className="of-text" onClick={() => setAgain((n) => n + 1)}>Look once more</button> : null}
    </SidePanel>
  );
}
