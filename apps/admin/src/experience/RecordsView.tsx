"use client";

// All customer records: everyone with what is stored about them, to download, and to take test entries out of the
// business. Nothing goes before the office has seen what goes, and everything removed can come back.
import { useMemo, useState } from "react";
import { customersCsv, pickOf, pickWords, recordsShown, recordWords, visitsCsv, type Pick, type RecordFilter, type Records, type RemovalPlan } from "../lib/customer-records";
import { saveCsv } from "../lib/csv";
import { formatDate, formatPaise } from "../lib/format";
import { statusLabel } from "../lib/status-label";
import { Chips } from "./floor-view";
import { Head, Note, Row, Rows, Sec } from "./office-kit";
import { SidePanel } from "./SidePanel";
import { Said, useSaving } from "./use-saving";

const PAGE = 40;
const FILTERS: readonly (readonly [RecordFilter, string])[] = [["all", "All"], ["app", "On the app"], ["walkin", "Walk-ins"], ["novisit", "No visits"]];
const lineOf = (n: number) => `${n} record${n === 1 ? "" : "s"}`;

export function RecordsView({ data, today, onBack, onCheck, onRemove, onBringBack, onSeparate }: {
  data: Records; today: string; onBack: () => void; onCheck: (p: Pick) => Promise<RemovalPlan>; onRemove: (p: Pick, key: string) => Promise<unknown>; onBringBack: (removalId: string) => Promise<unknown>; onSeparate: (joinId: string) => Promise<unknown>;
}) {
  const [filter, setFilter] = useState<RecordFilter>("all");
  const [search, setSearch] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const [plan, setPlan] = useState<RemovalPlan | null>(null);
  const [open, setOpen] = useState(false);
  const { busy, said, run } = useSaving();
  const rows = useMemo(() => recordsShown(data.customers, filter, search), [data.customers, filter, search]);
  const here = useMemo(() => data.customers.filter((c) => !c.deleted), [data.customers]);
  const pick = useMemo(() => pickOf(data.customers, ticked), [data.customers, ticked]);
  const words = pickWords(pick);
  const tick = (id: string, on: boolean) => setTicked((old) => { const next = new Set(old); if (on) next.add(id); else next.delete(id); return next; });
  const check = () => run(async () => { setPlan(await onCheck(pick)); setOpen(true); }, "");
  const remove = async () => {
    if (plan && await run(() => onRemove(pick, plan.key), `Removed ${words}. You can bring it back below.`)) { setTicked(new Set()); setOpen(false); }
  };
  const box = (id: string, name: string, on: boolean, disabled = false) => <label className="of-rec-tick"><input type="checkbox" aria-label={`Choose ${name}`} checked={on} disabled={disabled} onChange={(e) => tick(id, e.target.checked)} /></label>;

  return (
    <div className="of-page">
      <Head title="All records" sub={`${here.length} ${here.length === 1 ? "customer" : "customers"}, ${here.filter((c) => c.onApp).length} on the app`} onBack={onBack} />
      <div className="of-tools-row">
        <Chips label="Show" value={filter} options={FILTERS} onPick={(f) => { setFilter(f); setLimit(PAGE); }} />
        <input className="of-field of-find" type="search" aria-label="Find by name, phone, email or plate" placeholder="Name, phone or plate" value={search} onChange={(e) => { setSearch(e.target.value); setLimit(PAGE); }} />
      </div>
      <div className="of-reach" role="group" aria-label="Download">
        <button type="button" onClick={() => saveCsv(`autodeck-customers-${today}`, customersCsv(rows))}>Download customers</button>
        <button type="button" onClick={() => saveCsv(`autodeck-visits-${today}`, visitsCsv(rows))}>Download visits</button>
      </div>
      {open ? null : <Said said={said?.text ? said : null} />}
      {rows.length ? (
        <Rows>
          {rows.slice(0, limit).map((c) => {
            const whole = ticked.has(c.id);
            const line = <><span className="of-row-in"><b>{c.name}</b><small>{recordWords(c)}</small>{c.team ? <small>Also on the team</small> : null}</span><em data-tone="plain">{c.paidPaise ? formatPaise(c.paidPaise) : "Nothing paid"}</em></>;
            return (
              <div key={c.id} className="of-rec">
                {box(c.id, c.name, whole, c.team)}
                {c.visits.length ? (
                  <details><summary className="of-row">{line}</summary>
                    {c.visits.map((v) => <div key={v.id} className="of-rec">{box(v.id, `${v.what} on ${formatDate(v.date)}`, whole || ticked.has(v.id), whole)}<Row title={v.what} sub={[formatDate(v.date), v.car, v.kind === "booking" ? "Booked" : "Came without booking", statusLabel(v.status)].filter(Boolean).join(", ")} end={formatPaise(v.paidPaise)} tone="plain" /></div>)}
                  </details>
                ) : <div className="of-row">{line}</div>}
              </div>
            );
          })}
        </Rows>
      ) : <Note title="Nobody found">Try fewer letters or another filter.</Note>}
      {rows.length > limit ? <button type="button" className="of-more" onClick={() => setLimit((n) => n + PAGE)}>{`Show ${Math.min(rows.length - limit, PAGE)} more`}</button> : null}
      {data.joins?.length ? (
        <Sec title="Joined before">
          <Rows>{data.joins.map((j) => <Row key={j.id} title={j.names.join(" and ")} sub={formatDate(j.at)} end="Take apart" onPress={() => { if (!busy) void run(() => onSeparate(j.id), "They are two customers again."); }} />)}</Rows>
        </Sec>
      ) : null}
      {data.removals.length ? (
        <Sec title="Removed before">
          <Rows>{data.removals.map((r) => <Row key={r.id} title={r.names.join(", ")} sub={`${formatDate(r.at)}, ${lineOf(r.records)}`} {...(r.state === "restored" ? { end: "Back in the list", tone: "plain" as const } : { end: "Bring back", onPress: () => { if (!busy) void run(() => onBringBack(r.id), "Brought back."); } })} />)}</Rows>
        </Sec>
      ) : null}
      {words ? (
        <div className="of-picked" role="group" aria-label="Chosen">
          <b>{words}</b><button type="button" className="of-text" onClick={() => setTicked(new Set())}>Clear</button>
          <button type="button" className="of-go of-go--small" disabled={busy} onClick={() => void check()}>{busy ? "Checking" : "Check what goes"}</button>
        </div>
      ) : null}
      <SidePanel open={open} title="Remove test entries" sub={words} onClose={() => setOpen(false)}
        foot={plan && !plan.stops.length ? <button type="button" className="of-go" disabled={busy} onClick={() => void remove()}>{busy ? "Removing" : `Remove ${lineOf(plan.records)}`}</button> : undefined}>
        {plan?.stops.map((s) => <Note key={s} title="This cannot go yet">{s}</Note>)}
        {plan ? <>
          <Sec title="What goes"><Rows>{plan.counts.map((c) => <Row key={c.what} title={c.what} end={String(c.n)} tone="plain" />)}</Rows></Sec>
          {plan.onlinePaise || plan.counterPaise ? <Sec title="Money in these"><Rows>
            {plan.onlinePaise ? <Row title="Paid online" sub="Razorpay keeps its own record" end={formatPaise(plan.onlinePaise)} tone="late" /> : null}
            {plan.counterPaise ? <Row title="Paid at the counter" end={formatPaise(plan.counterPaise)} tone="plain" /> : null}
            {plan.returnedPaise ? <Row title="Given back" end={formatPaise(plan.returnedPaise)} tone="plain" /> : null}
          </Rows></Sec> : null}
          <Note title="Reports stop counting these">Day closes already done keep their totals. A copy is kept, so you can bring everything back.</Note>
        </> : null}
        {open ? <Said said={said?.ok ? null : said} /> : null}
      </SidePanel>
    </div>
  );
}
