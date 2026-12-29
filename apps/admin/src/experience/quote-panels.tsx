"use client";

// One price in the side panel: what the team found, the price, and what the customer said. Nothing here
// works out a price: the server adds up the lines, and the customer's yes is for that exact price.
import { useState, type ReactNode } from "react";
import { closedByOffice, priceEnded, QUOTE_CHANNEL_LABEL, QUOTE_EVENT_LABEL, QUOTE_LINE_KIND_LABEL, QUOTE_PHASE_LABEL, askedWork, quoteDraftSubtotal, referenceServiceFamily, type Booking, type QuoteCommand, type QuoteDraftLine, type QuoteTimelineEntry, type Service } from "@autodeck/core";
import { formatDate, formatPaise } from "../lib/format";
import type { GaragePriceRow } from "../lib/office-queues";
import type { HalfPaid, OrdersDesk } from "../lib/orders-service";
import type { ServiceQuote } from "../lib/quotes-service";
import { DropRequest } from "../components/DropRequest";
import { AnswerCard } from "./office-answer";
import { sentAt } from "./garage-quotes";
import { Fold, Named, Note, Row, Rows, Sec, Tick } from "./office-kit";
import { askVendorWords, vendorFor } from "./order-desk";
import { TakeHalf } from "./TakeHalf";
import { SidePanel } from "./SidePanel";
import { Said, useSaving } from "./use-saving";
import { WORK_TIMES } from "./write-price";

/** The studio terms every price goes out under. The customer's yes is stored against it. */
const TERMS = "studio-1";
const who = (by: string) => (by === "customer" ? "Customer" : by === "staff" ? "Team" : "Office");

export function PriceLines({ lines }: { lines: QuoteDraftLine[] }) {
  return (
    <div className="of-card of-sum">
      {lines.map((l, i) => <div key={i}><span>{l.label || QUOTE_LINE_KIND_LABEL[l.kind]}<small>{QUOTE_LINE_KIND_LABEL[l.kind]}</small></span><span>{formatPaise(l.amountPaise)}</span></div>)}
      <div className="of-sum-all"><span>Total</span><b>{formatPaise(quoteDraftSubtotal(lines))}</b></div>
    </div>
  );
}

/** Back to the team, with what to change. */
export function SendBack({ busy, onSend }: { busy: boolean; onSend: (note: string) => void }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  if (!open) return <Rows><Row onPress={() => setOpen(true)} title="Something to change?" end="Send back" /></Rows>;
  return (
    <form className="of-write" onSubmit={(e) => { e.preventDefault(); if (note.trim().length >= 3 && !busy) onSend(note.trim()); }}>
      <input className="of-field" aria-label="What should the team change?" placeholder="What should the team change?" maxLength={500} disabled={busy} value={note} onChange={(e) => setNote(e.target.value)} />
      <div className="of-pair"><button type="button" className="of-btn" disabled={busy} onClick={() => setOpen(false)}>Keep it</button><button type="submit" className="of-btn" disabled={busy || note.trim().length < 3}>Send back</button></div>
    </form>
  );
}

/** A price the team wrote after checking a garage car. */
export function GaragePricePanel({ row, open, onClose, decide }: { row: GaragePriceRow | null; open: boolean; onClose: () => void; decide: (r: GaragePriceRow, decision: "send" | "return", note?: string) => Promise<unknown> }) {
  const { busy, said, run } = useSaving();
  const [done, setDone] = useState(false);
  if (!row) return null;
  const d = row.draft;
  const go = (decision: "send" | "return", note?: string) => void run(() => decide(row, decision, note), decision === "send" ? "Sent. They answer in the app, or you call them." : "Sent back to the team.").then((ok) => { if (ok) setDone(true); });
  return (
    <SidePanel open={open} title={row.car} sub={`From the team, ${sentAt(d.submittedAt)}`} onClose={onClose}
      foot={done ? null : <button type="button" className="of-go" disabled={busy} onClick={() => go("send")}>{busy ? "Sending" : "Send to the customer"}</button>}>
      {d.findings ? <Note title="What the team found">{d.findings}</Note> : null}
      <PriceLines lines={d.lines} />
      <Said said={said} />
      {done ? null : <SendBack busy={busy} onSend={(note) => go("return", note)} />}
      <Rows><Row href={`/bookings/${d.bookingId}`} title="This visit" sub="Car, customer, past prices" end="Open" /></Rows>
    </SidePanel>
  );
}

/** A garage price the customer has not answered. */
export function SentPricePanel({ booking, car, open, onClose, reach, save }: { booking: Booking | null; car: string; open: boolean; onClose: () => void; reach?: ReactNode; save: (b: Booking, yes: boolean, channel: keyof typeof QUOTE_CHANNEL_LABEL, note: string) => Promise<unknown> }) {
  const [done, setDone] = useState("");
  if (!booking) return null;
  return (
    <SidePanel open={open} title={car} sub={`Price sent ${sentAt(booking.updatedAt)}`} onClose={onClose}>
      {reach}
      <div className="of-card of-sum"><div className="of-sum-all"><span>Price sent</span><b>{formatPaise(booking.totalAmount)}</b></div></div>
      {done ? <p role="status" className="of-soft">{done}</p> : <AnswerCard amount={booking.totalAmount} save={async (yes, channel, note) => { await save(booking, yes, channel, note); setDone(yes ? "Saved. The team can start." : "Saved. They are told to collect the car."); }} />}
      <Rows><Row href={`/bookings/${booking.id}`} title="This visit" sub="Car, customer, past prices" end="Open" /></Rows>
    </SidePanel>
  );
}

/** Who did what and when. The full trail stays in Who changed what. */
export function QuoteTimeline({ history }: { history: QuoteTimelineEntry[] | undefined }) {
  if (!history?.length) return null;
  return <Rows>{[...history].reverse().map((h, i) => <Row key={i} title={QUOTE_EVENT_LABEL[h.event] ?? h.event} sub={[who(h.by), sentAt(new Date(h.at).toISOString()), h.note ?? ""].filter(Boolean).join(", ")} />)}</Rows>;
}

export type PastQuote = Pick<ServiceQuote, "id" | "phase" | "scope" | "offer">;
export type HistoryKey = { vehicleId: string } | { customerId: string };
/** Every price for the same car, or for the same customer. */
export function PastQuotes({ quote, load }: { quote: Pick<ServiceQuote, "id" | "scope" | "customerId">; load: (key: HistoryKey) => Promise<PastQuote[]> }) {
  const [open, setOpen] = useState<"car" | "customer" | null>(null);
  const [rows, setRows] = useState<PastQuote[] | null>(null);
  const [error, setError] = useState(false);
  async function show(kind: "car" | "customer") {
    if (open === kind) { setOpen(null); return; }
    setOpen(kind); setRows(null); setError(false);
    try { setRows((await load(kind === "car" ? { vehicleId: quote.scope.vehicleId } : { customerId: quote.customerId })).filter((r) => r.id !== quote.id)); } catch { setError(true); }
  }
  return (
    <Sec title="Past prices">
      <div className="of-seg of-seg--wide" role="group" aria-label="Past prices for">{([["car", "This car"], ["customer", "This customer"]] as const).map(([k, l]) => <button key={k} type="button" aria-pressed={open === k} onClick={() => void show(k)}>{l}</button>)}</div>
      {!open ? null : error ? <p role="alert" className="of-error">Past prices could not load. Try again.</p> : !rows ? <p role="status" className="of-soft">Loading</p>
        : rows.length ? <Rows>{rows.map((r) => <Row key={r.id} title={askedWork(r.scope.coverage).work} sub={QUOTE_PHASE_LABEL[r.phase]} {...(r.offer ? { end: formatPaise(r.offer.totalPaise) } : {})} tone="plain" />)}</Rows> : <Note title={open === "car" ? "No other price for this car" : "No other price for this customer"} />}
    </Sec>
  );
}

type Draft = { price: string; minutes: string; included: string; excluded: string; serviceId: string; mustOrder?: boolean };
/** The offer as the server expects it, or the first thing to fix. */
export function offerFrom(q: ServiceQuote, d: Draft, services: Service[]): { command: QuoteCommand } | { error: string } {
  const lines = q.draft?.state === "with_office" ? q.draft.lines.map((l) => ({ kind: l.kind, label: l.label, amountPaise: l.amountPaise })) : null;
  const chosen = services.find((s) => s.id === d.serviceId);
  if (!lines && q.scope.serviceId === null && !chosen) return { error: "Choose the service it is for." };
  const text = d.price.replace(/[,\s]/g, "");
  if (!lines && (!/^\d{1,8}(\.\d{1,2})?$/.test(text) || Number(text) <= 0)) return { error: "Write the price in rupees." };
  if (!Number(d.minutes)) return { error: "Choose how long the work takes." };
  if (!d.included.trim()) return { error: "Say what the price includes." };
  return { command: {
    kind: "offer", ...(!lines && q.scope.serviceId === null && chosen ? { binding: { serviceId: chosen.id, productKey: chosen.productKey ?? null, coverage: chosen.name } } : {}),
    offer: { revision: (q.offer?.revision ?? 0) + 1, totalPaise: lines ? quoteDraftSubtotal(lines) : Math.round(Number(text) * 100), workingMinutes: Number(d.minutes), included: d.included.trim(), excluded: d.excluded.trim(), termsVersion: TERMS, ...(lines ? { lines } : {}), ...(d.mustOrder ? { mustOrder: true } : {}) },
  } };
}

function OfferForm({ quote: q, services, busy, onSend, label }: { quote: ServiceQuote; services: Service[]; busy: boolean; onSend: (c: QuoteCommand) => void; label: string }) {
  const lines = q.draft?.state === "with_office" ? q.draft.lines : null;
  const [d, setD] = useState<Draft>({ price: "", minutes: "", included: lines ? lines.map((l) => l.label).join(", ") : q.offer?.included ?? "", excluded: q.offer?.excluded ?? "", serviceId: "", mustOrder: lines ? q.draft?.mustOrder === true : q.offer?.mustOrder === true });
  const [problem, setProblem] = useState("");
  const family = q.requestedReference ? referenceServiceFamily(q.requestedReference) : "ceramic";
  const time = <select className="of-field" aria-label="How long the work takes" disabled={busy} value={d.minutes} onChange={(e) => setD({ ...d, minutes: e.target.value })}><option value="">How long</option>{WORK_TIMES.map(([m, w]) => <option key={m} value={m}>{w}</option>)}</select>;
  return (
    <form className="of-write of-write--wide" onSubmit={(e) => { e.preventDefault(); if (busy) return; const r = offerFrom(q, d, services); if ("error" in r) { setProblem(r.error); return; } setProblem(""); onSend(r.command); }}>
      {!lines && q.scope.serviceId === null ? <Named name="Service"><select className="of-field" disabled={busy} value={d.serviceId} onChange={(e) => setD({ ...d, serviceId: e.target.value })}><option value="">Choose</option>{services.filter((s) => s.category === family).map((s) => <option key={s.id} value={s.id}>{[s.name, s.brand && !s.name.toLowerCase().startsWith(s.brand.toLowerCase()) ? s.brand : ""].filter(Boolean).join(", ")}</option>)}</select></Named> : null}
      {lines ? time : <div className="of-price-time"><input className="of-field" inputMode="decimal" aria-label="Full price in rupees" placeholder="₹ Full price" disabled={busy} value={d.price} onChange={(e) => setD({ ...d, price: e.target.value })} />{time}</div>}
      <Named name="What it includes"><textarea className="of-field" rows={2} maxLength={2000} disabled={busy} value={d.included} onChange={(e) => setD({ ...d, included: e.target.value })} /></Named>
      <Named name="Not included"><input className="of-field" maxLength={2000} disabled={busy} value={d.excluded} placeholder="Old damage, extra parts" onChange={(e) => setD({ ...d, excluded: e.target.value })} /></Named>
      <Tick on={d.mustOrder === true} label="We must order something for this" disabled={busy} onChange={(v) => setD({ ...d, mustOrder: v })} />
      {d.mustOrder ? <p className="of-soft">They pay 50% after they say yes. They pick a time once it is here.</p> : null}
      {problem ? <p role="alert" className="of-error">{problem}</p> : null}
      <button type="submit" className="of-go" disabled={busy}>{busy ? "Sending" : label}</button>
    </form>
  );
}

/** Before a price goes out: what this costs us, if we have written it down, and a vendor to ask. The customer never sees it. */
export function AskVendor({ serviceId, what, car, services, load }: { serviceId: string | null; what: string; car: string; services: Service[]; load: () => Promise<OrdersDesk> }) {
  const [desk, setDesk] = useState<OrdersDesk | null>(null);
  const [state, setState] = useState<"shut" | "loading" | "open" | "failed">("shut");
  const open = () => { setState("loading"); load().then((d) => { setDesk(d); setState("open"); }, () => setState("failed")); };
  if (!desk || state !== "open") return <Rows>{state === "loading" ? <Row title="Loading vendors" /> : <Row onPress={open} title="Not sure of the cost?" sub={state === "failed" ? "Vendors could not load. Try again." : "Ask a vendor first"} end="Ask" />}</Rows>;
  const cost = serviceId ? desk.stock.find((s) => s.id === serviceId)?.costPaise ?? null : null, usual = serviceId ? vendorFor(serviceId, desk, services) : null;
  const list = desk.vendors.filter((v) => v.active && v.phone).sort((a, b) => Number(b.id === usual?.id) - Number(a.id === usual?.id) || a.name.localeCompare(b.name));
  return (
    <Sec title="Ask a vendor">
      <Rows>
        {cost !== null ? <Row title="It costs us" sub="From your stock list" end={formatPaise(cost)} tone="plain" /> : null}
        {list.map((v) => <a key={v.id} className="of-row" href={`https://wa.me/${(v.phone ?? "").replace(/\D/g, "")}?text=${encodeURIComponent(askVendorWords(what, car))}`} target="_blank" rel="noreferrer"><span className="of-row-in"><b>{v.name}</b>{v.brands.length ? <small>{v.brands.join(", ")}</small> : null}</span><em data-tone="act">WhatsApp</em></a>)}
        {list.length ? null : <Row href="/orders" title="No vendor with a number yet" sub="Add them in Orders" end="Open" />}
      </Rows>
    </Sec>
  );
}

export const quoteCar = (q: ServiceQuote) => [q.vehicle?.make, q.vehicle?.model].filter(Boolean).join(" ") || "Car";
/** What the customer asked the price for. */
export const quoteWork = (q: ServiceQuote) => (q.requestedReference ? [q.requestedReference.brand, q.requestedReference.name].filter(Boolean).join(" ") : q.service?.name ?? askedWork(q.scope.coverage).work);

/** A price a customer asked for. */
export function ServiceQuotePanel({ quote: q, services, open, onClose, send, load, reach, order, vendors }: { /** The vendors and our costs, read only when asked for. */ vendors?: () => Promise<OrdersDesk>; quote: ServiceQuote | null; /** Said yes to work we must order: the Office takes the half. */ order?: (q: ServiceQuote, method: HalfPaid) => Promise<unknown>; services: Service[]; open: boolean; onClose: () => void; send: (q: ServiceQuote, c: QuoteCommand) => Promise<unknown>; load: (key: HistoryKey) => Promise<PastQuote[]>; reach?: ReactNode }) {
  const { busy, said, run } = useSaving();
  if (!q) return null;
  const act = (c: QuoteCommand, done: string) => void run(() => send(q, c), done);
  const draft = q.draft, waiting = draft?.state === "with_office", form = (label: string) => <OfferForm key={`${q.id}:${q.version}`} quote={q} services={services} busy={busy} onSend={(c) => act(c, "Sent. They answer in the app, or you call them.")} label={label} />;
  const now = Date.now(), ended = priceEnded(q, now), isOut = q.phase === "offered" || q.phase === "accepted";
  /** They asked again after it ended: the old price can go out as it is. */
  const again = !!q.offer && (q.phase === "requested" || q.phase === "inspection_completed") && !(waiting && draft && JSON.stringify(draft.lines) !== JSON.stringify(q.offer.lines));
  const asked = q.requestedReference?.requestedWork ?? (askedWork(q.scope.coverage).answers || (q.scope.coverage !== quoteWork(q) ? q.scope.coverage : ""));
  return (
    <SidePanel open={open} title={quoteCar(q)} sub={[q.customer?.name ?? "Customer", QUOTE_PHASE_LABEL[q.phase]].join(", ")} onClose={onClose}>
      {reach}
      <Note title={quoteWork(q)}>{asked}</Note>
      {q.requestedReference && q.scope.serviceId ? <Note title="Not the one they asked for">They are told it is a different product before they say yes.</Note> : null}
      {(draft?.findings || q.findings) ? <Note title="What the team found">{draft?.findings || q.findings}</Note> : null}
      {waiting && draft ? <PriceLines lines={draft.lines} /> : q.offer?.lines?.length ? <PriceLines lines={q.offer.lines} /> : q.offer ? <div className="of-card of-sum"><div className="of-sum-all"><span>{q.phase === "offered" ? "Price sent" : "Last price"}</span><b>{formatPaise(q.offer.totalPaise)}</b></div></div> : null}
      {q.offer?.goodTill && isOut ? <p className="of-soft">{ended ? "Ended" : "Good till"} {formatDate(new Date(q.offer.goodTill).toISOString())}</p> : null}
      <Said said={said} />
      {ended || again ? <Rows><Row onPress={() => { if (!busy) act({ kind: "extend" }, "Open again. They are told."); }} title={again ? "Same price is fine?" : "Keep this price?"} sub="It opens for a fresh set of days" end={again ? "Send it again" : "Keep it"} /></Rows> : null}
      {q.phase === "accepted" && q.offer?.mustOrder && order ? <TakeHalf totalPaise={q.offer.totalPaise} take={(method) => order(q, method)} /> : null}
      {vendors && (q.phase === "requested" || q.phase === "inspection_completed") ? <AskVendor serviceId={q.scope.serviceId} what={waiting && draft ? draft.lines.filter((l) => l.kind === "part").map((l) => l.label).join(", ") || quoteWork(q) : quoteWork(q)} car={quoteCar(q)} services={services} load={vendors} /> : null}
      {waiting && draft ? <>{form("Send to the customer")}<SendBack busy={busy} onSend={(note) => act({ kind: "return_draft", draftRevision: draft.revision, note }, "Sent back to the team.")} /></>
        : q.phase === "requested" || q.phase === "inspection_completed" ? form("Send the price")
        : q.phase === "offered" && q.offer ? <><AnswerCard amount={q.offer.totalPaise} save={(yes, channel, note) => send(q, { kind: "office_answer", decision: yes ? "accept" : "decline", offerRevision: q.offer?.revision ?? 0, channel, note })} /><Fold title="Send a new price">{form("Send the new price")}</Fold></>
        : q.phase === "declined" ? <>{q.offer && !closedByOffice(q) ? <Rows><Row onPress={() => { if (!busy) act({ kind: "reopen" }, "Asked again, at the same price."); }} title="They changed their mind?" sub="Same price, nothing starts yet" end="Ask again" /></Rows> : null}<Fold title={q.offer ? "Send a new price" : "Send a price after all"}>{form("Send the new price")}</Fold></> : null}
      {draft?.state === "returned" && draft.returnNote ? <Note title="Sent back to the team">{draft.returnNote}</Note> : null}
      {q.officeAnswer ? <Note title={`Answered ${QUOTE_CHANNEL_LABEL[q.officeAnswer.channel].toLowerCase()}`}>{q.officeAnswer.note !== QUOTE_CHANNEL_LABEL[q.officeAnswer.channel] ? q.officeAnswer.note : null}</Note> : null}
      {q.phase !== "declined" && q.phase !== "visit_booked" ? <DropRequest word="Say no" ask="The request closes and the customer is told. You can still send a price later." yes="Yes, say no" done="Closed. The customer is told." act={() => send(q, { kind: "close" })} /> : null}
      <Rows><Row href={`/customers/${q.customerId}`} title={q.customer?.name ?? "Customer"} sub="Calls, messages, bills" end="Open" /></Rows>
      {q.history?.length ? <Fold title="Step by step"><QuoteTimeline history={q.history} /></Fold> : null}
      <PastQuotes quote={q} load={load} />
    </SidePanel>
  );
}
