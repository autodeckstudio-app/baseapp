"use client";

// Who changed what. Every price, payment, bill and step is kept, and nobody can edit or delete a line.
import { useState } from "react";
import type { AuditLog } from "@autodeck/core";
import { auditActor, auditTarget, auditVerb } from "../lib/audit-display";
import { formatDateTime, formatPaise } from "../lib/format";
import { statusLabel } from "../lib/status-label";
import { Chips } from "./floor-view";
import { Fold, Note, Row, Rows, Sec } from "./office-kit";
import { SidePanel } from "./SidePanel";

type Names = Record<string, string>;
export type AuditShow = "all" | "prices";
const PAGE = 60;
const reasonOf = (e: AuditLog) => String(e.after?.["reason"] ?? e.after?.["rejectionReason"] ?? e.metadata?.["reason"] ?? "");
const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "₹1,600 to ₹1,200" for a price change, with what it was for. */
export function priceChange(e: AuditLog): { title: string; what: string } | null {
  if (e.action !== "job.price_overridden" && e.action !== "job.service_changed") return null;
  const money = (side: Record<string, unknown> | null | undefined) => formatPaise(Number(side?.["totalAmount"] ?? 0));
  const changes = Array.isArray(e.metadata?.["changes"]) ? (e.metadata["changes"] as { label: string; toPaise: number }[]) : [];
  const what = e.action === "job.service_changed" ? `${String(e.before?.["serviceName"] ?? "Previous service")} to ${String(e.after?.["serviceName"] ?? "new service")}` : changes.length > 1 ? changes.map((c) => `${c.label} ${formatPaise(c.toPaise)}`).join(", ") : "";
  return { title: `${money(e.before)} to ${money(e.after)}`, what: [what, e.metadata?.["mode"] === "raise_after_partial_payment" ? "after part payment" : ""].filter(Boolean).join(", ") };
}

/** A day's records in short: what happened, to what, and who did it. */
export function ChangeRows({ entries, who, labels, onOpen }: { entries: AuditLog[]; who: Names; labels: Names; onOpen?: (e: AuditLog) => void }) {
  return (
    <Rows>{entries.map((e) => {
      const price = priceChange(e);
      return <Row key={e.id} {...(onOpen ? { onPress: () => onOpen(e) } : {})} title={price ? price.title : upper(`${auditVerb(e)} ${auditTarget(e, labels).label}`)}
        sub={[auditActor(e, who), price ? auditTarget(e, labels).label : "", formatDateTime(e.createdAt), reasonOf(e)].filter(Boolean).join(", ")} {...(onOpen ? { end: "See" } : {})} />;
    })}</Rows>
  );
}

const plain = (v: unknown): string | null => (v === null || v === undefined || v === "" ? "nothing" : typeof v === "boolean" ? (v ? "yes" : "no") : typeof v === "string" ? v : typeof v === "number" ? String(v) : null);
/** Simple values that differ, in words. Long lists and ids stay in the full record. */
export function differences(e: AuditLog): { name: string; from: string; to: string }[] {
  const before = e.before ?? {}, after = e.after ?? {};
  return [...new Set([...Object.keys(before), ...Object.keys(after)])].flatMap((k) => {
    if (/(^id$|Id$|At$|Key$)/.test(k)) return [];
    const paise = /amount|paise|price/i.test(k), say = (v: unknown) => (paise && typeof v === "number" ? formatPaise(v) : plain(v));
    const from = say(before[k]), to = say(after[k]);
    return from === null || to === null || from === to ? [] : [{ name: upper(k.replace(/InPaise$|Paise$/, "").replace(/([A-Z])/g, " $1").toLowerCase()), from, to }];
  });
}

export function AuditView(p: { show: AuditShow; onShow: (s: AuditShow) => void; entries: AuditLog[] | null; prices: AuditLog[] | null; error: string | null; who: Names; labels: Names }) {
  const [search, setSearch] = useState("");
  const [type, setType] = useState("");
  const [person, setPerson] = useState("");
  const [day, setDay] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const [seen, setSeen] = useState<AuditLog | null>(null);
  const [open, setOpen] = useState(false);
  const all = p.show === "prices" ? p.prices : p.entries;
  const q = search.trim().toLowerCase();
  const localDay = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const rows = (all ?? []).filter((e) => (!person || e.performedBy === person) && (!type || p.show === "prices" || e.entityType === type) && (!day || localDay(e.createdAt) === day)
    && (!q || [auditActor(e, p.who), auditTarget(e, p.labels).label, auditVerb(e), e.entityId, reasonOf(e)].join(" ").toLowerCase().includes(q)));
  const people = [...new Set((all ?? []).map((e) => e.performedBy))], types = [...new Set((p.entries ?? []).map((e) => e.entityType))].sort();
  const target = seen ? auditTarget(seen, p.labels) : null, diff = seen ? differences(seen) : [];
  return (
    <div className="of-page">
      <h1 className="of-only-read">Who changed what</h1>
      <div className="of-tools-row">
        <Chips label="Show" value={p.show} options={[["all", "Everything"], ["prices", "Prices"]]} onPick={(s) => { setLimit(PAGE); p.onShow(s); }} />
        <input className="of-field" type="search" aria-label="Find a change" placeholder="Person, car or bill" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      <div className="of-filters">
        <select className="of-field" aria-label="Who" value={person} onChange={(e) => setPerson(e.target.value)}><option value="">Everyone</option>{people.map((id) => <option key={id} value={id}>{auditActor((all ?? []).find((e) => e.performedBy === id) as AuditLog, p.who)}</option>)}</select>
        {p.show === "all" ? <select className="of-field" aria-label="What" value={type} onChange={(e) => setType(e.target.value)}><option value="">All records</option>{types.map((t) => <option key={t} value={t}>{statusLabel(t)}</option>)}</select> : null}
        <input className="of-field" type="date" aria-label="Day" value={day} onChange={(e) => setDay(e.target.value)} />
      </div>
      {p.error ? <p className="of-error" role="alert">{p.error}</p> : !all ? <p className="of-soft" role="status">Loading</p>
        : rows.length ? <ChangeRows entries={rows.slice(0, limit)} who={p.who} labels={p.labels} onOpen={(e) => { setSeen(e); setOpen(true); }} /> : <Note title={all.length ? "Nothing matches" : "No changes yet"} />}
      {rows.length > limit ? <button type="button" className="of-btn" onClick={() => setLimit(limit + PAGE)}>Show more</button> : null}
      <SidePanel open={open} title={seen ? priceChange(seen)?.title ?? upper(`${auditVerb(seen)} ${target?.label ?? ""}`) : ""} sub={seen ? formatDateTime(seen.createdAt) : ""} onClose={() => setOpen(false)}>
        {seen ? (
          <>
            {reasonOf(seen) ? <Note title="Why">{reasonOf(seen)}</Note> : null}
            <Rows>
              <Row title={auditActor(seen, p.who)} sub={seen.metadata?.["automatic"] ? "By itself" : statusLabel(seen.performedByRole)} />
              {target?.href ? <Row href={target.href} title={target.label} sub={statusLabel(seen.entityType)} end="Open" /> : <Row title={target?.label ?? ""} sub={statusLabel(seen.entityType)} />}
              {priceChange(seen)?.what ? <Row title={priceChange(seen)?.what ?? ""} /> : null}
            </Rows>
            {diff.length ? <Sec title="What changed"><Rows>{diff.map((d) => <Row key={d.name} title={d.name} sub={seen.before ? `${d.from} to ${d.to}` : d.to} />)}</Rows></Sec> : null}
            <Fold title="Full record"><pre className="of-code">{JSON.stringify({ record: seen.entityId, before: seen.before ?? null, after: seen.after ?? null }, null, 2)}</pre></Fold>
          </>
        ) : null}
      </SidePanel>
    </div>
  );
}
