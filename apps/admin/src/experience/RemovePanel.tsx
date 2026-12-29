"use client";

// Taking a customer out: what goes with them is shown first, a copy is kept, and All records brings them back.
import { useEffect, useState } from "react";
import type { RemovalPlan } from "../lib/customer-records";
import { formatPaise } from "../lib/format";
import { Note, Row, Rows, Sec } from "./office-kit";
import { SidePanel } from "./SidePanel";
import { Said, useSaving } from "./use-saving";

export function WhatGoes({ plan }: { plan: RemovalPlan | null }) {
  if (!plan) return null;
  return (
    <>
      {plan.stops.map((s) => <Note key={s} title="This cannot go yet">{s}</Note>)}
      <Sec title="What goes"><Rows>{plan.counts.map((c) => <Row key={c.what} title={c.what} end={String(c.n)} tone="plain" />)}</Rows></Sec>
      {plan.onlinePaise || plan.counterPaise ? <Sec title="Money in these"><Rows>
        {plan.onlinePaise ? <Row title="Paid online" sub="Razorpay keeps its own record" end={formatPaise(plan.onlinePaise)} tone="late" /> : null}
        {plan.counterPaise ? <Row title="Paid at the counter" end={formatPaise(plan.counterPaise)} tone="plain" /> : null}
        {plan.returnedPaise ? <Row title="Given back" end={formatPaise(plan.returnedPaise)} tone="plain" /> : null}
      </Rows></Sec> : null}
      {plan.onlinePaise || plan.counterPaise ? <Note title="Reports stop counting these">Day closes already done keep their totals.</Note> : null}
      <p className="of-soft">A copy is kept. All records brings everything back.</p>
    </>
  );
}

type Who = { id: string; name: string; email?: string | undefined; phone?: string | undefined; onApp: boolean };
export function RemovePanel({ person, open, onClose, onCheck, onRemove, onDone }: {
  person: Who | null; open: boolean; onClose: () => void; onCheck: (id: string) => Promise<RemovalPlan>; onRemove: (id: string, key: string) => Promise<unknown>; onDone?: () => void;
}) {
  const [plan, setPlan] = useState<RemovalPlan | null>(null);
  const { busy, said, run } = useSaving();
  const id = person?.id ?? "";
  const look = () => run(async () => { setPlan(await onCheck(id)); }, "");
  useEffect(() => { setPlan(null); if (open && id) void look(); }, [open, id]);
  if (!person) return null;
  const remove = () => plan && void run(() => onRemove(id, plan.key), "").then((ok) => { if (ok) { onClose(); onDone?.(); } });
  return (
    <SidePanel open={open} title={`Remove ${person.name}`} sub={[person.phone, person.email].filter(Boolean).join(", ") || "No mobile or email saved"} onClose={onClose}
      foot={plan && !plan.stops.length ? <button type="button" className="of-go" disabled={busy} onClick={remove}>{busy ? "Removing" : "Remove"}</button> : undefined}>
      {!plan && !said ? <p role="status" className="of-soft">Checking what goes</p> : null}
      <WhatGoes plan={plan} />
      {plan && person.onApp ? <p className="of-soft">If they sign in again, they start as a new customer.</p> : null}
      <Said said={said?.ok ? null : said} />
      {said && !said.ok ? <button type="button" className="of-text" onClick={() => void look()}>Look once more</button> : null}
    </SidePanel>
  );
}
