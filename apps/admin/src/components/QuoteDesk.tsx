"use client";
// Office side of the garage quote (plan step 3, docs/GARAGE-QUOTES-PLAN.md): check the exact staff quote and
// send it, send it back with a note, record a customer's answer from a call or the counter, and reopen a
// quote the customer said no to. Nothing here computes a price: the server totals the lines in paise.
import { useState } from "react";
import {
  QUOTE_CHANNEL_LABEL,
  QUOTE_DRAFT_STATE_LABEL,
  QUOTE_EVENT_LABEL,
  QUOTE_LINE_KIND_LABEL,
  quoteDraftSubtotal,
  type QuoteCommand,
  type QuoteJourney,
  type QuoteTimelineEntry,
  QUOTE_PHASE_LABEL,
} from "@autodeck/core";
import { formatPaise } from "../lib/format";

export type OfficeQuoteRow = Pick<QuoteJourney, "id" | "version" | "phase" | "scope" | "offer" | "findings" | "draft" | "history" | "officeAnswer">;
type Channel = keyof typeof QUOTE_CHANNEL_LABEL;
const when = (at: number) => new Date(at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const byLabel = (by: string) => (by === "customer" ? "Customer" : by === "staff" ? "Floor" : "Office");

/** The office reviews the exact revision staff submitted and either sends those lines or sends them back. */
export function StaffDraftReview({ quote, busy, onCommand }: { quote: OfficeQuoteRow; busy: boolean; onCommand: (command: QuoteCommand) => void }) {
  const draft = quote.draft;
  const [minutes, setMinutes] = useState("");
  const [included, setIncluded] = useState(draft?.lines.map((l) => l.label).join("\n") ?? "");
  const [excluded, setExcluded] = useState("");
  const [terms, setTerms] = useState("");
  const [note, setNote] = useState("");
  const [problem, setProblem] = useState("");
  if (!draft) return null;
  const subtotal = quoteDraftSubtotal(draft.lines);
  const lines = draft.lines.map((l) => ({ kind: l.kind, label: l.label, amountPaise: l.amountPaise }));

  function send() {
    const workingMinutes = Number(minutes);
    if (!/^\d+$/.test(minutes) || !Number.isSafeInteger(workingMinutes) || workingMinutes <= 0) { setProblem("Enter the working minutes the customer should expect."); return; }
    if (!included.trim()) { setProblem("Say what the price includes."); return; }
    if (!terms.trim()) { setProblem("Enter the terms version this quote is sent under."); return; }
    setProblem("");
    onCommand({ kind: "offer", offer: { revision: (quote.offer?.revision ?? 0) + 1, totalPaise: subtotal, workingMinutes, included: included.trim(), excluded: excluded.trim(), termsVersion: terms.trim(), lines } });
  }
  function sendBack() {
    if (note.trim().length < 3) { setProblem("Say what staff should change."); return; }
    setProblem("");
    onCommand({ kind: "return_draft", draftRevision: draft!.revision, note: note.trim() });
  }

  return (
    <div className="ax-quote-desk">
      <div className="kv"><span>Staff quote · version {draft.revision}</span><span>{QUOTE_DRAFT_STATE_LABEL[draft.state]}</span></div>
      <p className="ax-note" style={{ whiteSpace: "pre-wrap" }}><strong>What the inspection found:</strong> {draft.findings}</p>
      {draft.lines.map((l, i) => <div key={i} className="kv"><span>{QUOTE_LINE_KIND_LABEL[l.kind]} · {l.label}</span><span>{formatPaise(l.amountPaise)}</span></div>)}
      <div className="kv"><span><strong>Total before GST</strong></span><span><strong>{formatPaise(subtotal)}</strong></span></div>
      {draft.state === "with_office" ? (
        <>
          <p className="ax-note">Sending keeps these exact lines. GST is added by the server when the price reaches the customer.</p>
          <label className="ax-form-row">Working minutes<input className="ax-input" inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value)} placeholder="For example 240" /></label>
          <label className="ax-form-row">Included work<textarea className="ax-input" value={included} onChange={(e) => setIncluded(e.target.value)} rows={3} /></label>
          <label className="ax-form-row">Not included<input className="ax-input" value={excluded} onChange={(e) => setExcluded(e.target.value)} placeholder="Existing damage, extra parts" /></label>
          <label className="ax-form-row">Terms version<input className="ax-input" value={terms} onChange={(e) => setTerms(e.target.value)} placeholder="As agreed for garage quotes" /></label>
          <div className="ax-quote-actions">
            <button type="button" className="ax-button ax-button--primary" disabled={busy} onClick={send}>Send this price to the customer</button>
            <input className="ax-input" maxLength={500} placeholder="What should staff change?" value={note} onChange={(e) => setNote(e.target.value)} />
            <button type="button" className="ax-button" disabled={busy} onClick={sendBack}>Send back to staff</button>
          </div>
        </>
      ) : draft.returnNote ? <p className="ax-note">Sent back: {draft.returnNote}</p> : null}
      {problem ? <p className="ax-note" role="alert">{problem}</p> : null}
    </div>
  );
}

/** A customer on the phone, on WhatsApp or at the counter: the office records their yes or no. */
export function OfficeAnswerBlock({ quote, busy, onCommand }: { quote: OfficeQuoteRow; busy: boolean; onCommand: (command: QuoteCommand) => void }) {
  const [channel, setChannel] = useState<Channel>("phone");
  const [note, setNote] = useState("");
  const [problem, setProblem] = useState("");
  if (!quote.offer || quote.phase !== "offered") {
    return quote.officeAnswer ? <p className="ax-note">Answer recorded {QUOTE_CHANNEL_LABEL[quote.officeAnswer.channel].toLowerCase()}: {quote.officeAnswer.note}</p> : null;
  }
  function answer(decision: "accept" | "decline") {
    if (note.trim().length < 3) { setProblem("Write who said it, for example: Rakesh said yes on a call at 4 pm."); return; }
    setProblem("");
    onCommand({ kind: "office_answer", decision, offerRevision: quote.offer!.revision, channel, note: note.trim() });
  }
  return (
    <div className="ax-quote-desk">
      <strong>Customer not on the app?</strong>
      <p className="ax-note">Record their answer to {formatPaise(quote.offer.totalPaise)}. Staff and the customer see who answered, how and when.</p>
      <div className="ax-quote-actions">
        <select className="ax-input" value={channel} onChange={(e) => setChannel(e.target.value as Channel)}>{Object.entries(QUOTE_CHANNEL_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <input className="ax-input" maxLength={300} placeholder="Who said it and when" value={note} onChange={(e) => setNote(e.target.value)} />
        <button type="button" className="ax-button ax-button--primary" disabled={busy} onClick={() => answer("accept")}>Customer said yes</button>
        <button type="button" className="ax-button" disabled={busy} onClick={() => answer("decline")}>Customer said no</button>
      </div>
      {problem ? <p className="ax-note" role="alert">{problem}</p> : null}
    </div>
  );
}

/** Either side can reopen a quote the customer said no to; it goes back to the customer to answer. */
export function ReopenQuote({ quote, busy, onCommand }: { quote: OfficeQuoteRow; busy: boolean; onCommand: (command: QuoteCommand) => void }) {
  const [note, setNote] = useState("");
  if (quote.phase !== "declined") return null;
  return (
    <div className="ax-quote-desk">
      <p className="ax-note">The customer said no. Reopening sends the same price back to them to answer; it does not start any work.</p>
      <div className="ax-quote-actions">
        <input className="ax-input" maxLength={500} placeholder="Why reopen (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
        <button type="button" className="ax-button" disabled={busy} onClick={() => onCommand({ kind: "reopen", ...(note.trim() ? { note: note.trim() } : {}) })}>Reopen for the customer</button>
      </div>
    </div>
  );
}

/** Who did what and when. The full trail stays in the audit log. */
export function QuoteTimeline({ history }: { history: QuoteTimelineEntry[] | undefined }) {
  if (!history?.length) return null;
  return (
    <div className="ax-quote-timeline">
      <strong>History</strong>
      <ol>
        {history.map((h, i) => (
          <li key={i}><span>{when(h.at)}</span> {QUOTE_EVENT_LABEL[h.event] ?? h.event} · {byLabel(h.by)}{h.note ? `: ${h.note}` : ""}</li>
        ))}
      </ol>
    </div>
  );
}

export type HistoryQuote = Pick<QuoteJourney, "id" | "phase" | "scope" | "offer">;
export type HistoryKey = { vehicleId: string } | { customerId: string };

/** Per-car and per-customer history (plan step 3): every quote on the same car or by the same customer. */
export function QuoteHistory({ quote, busy, load }: { quote: Pick<QuoteJourney, "id" | "scope" | "customerId">; busy: boolean; load: (key: HistoryKey) => Promise<HistoryQuote[]> }) {
  const [open, setOpen] = useState<"car" | "customer" | null>(null);
  const [rows, setRows] = useState<HistoryQuote[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  async function show(kind: "car" | "customer") {
    if (open === kind) { setOpen(null); return; }
    setOpen(kind); setLoading(true); setError("");
    try { setRows(await load(kind === "car" ? { vehicleId: quote.scope.vehicleId } : { customerId: quote.customerId })); }
    catch { setError("History could not load. Try again."); }
    finally { setLoading(false); }
  }
  return (
    <div className="ax-quote-history">
      <div className="ax-quote-actions">
        <button className="ax-button ax-button--secondary" disabled={busy || loading} onClick={() => void show("car")}>History for this car</button>
        <button className="ax-button ax-button--secondary" disabled={busy || loading} onClick={() => void show("customer")}>History for this customer</button>
      </div>
      {error ? <p role="alert">{error}</p> : null}
      {open && !loading && !error ? (rows.length ? (
        <div className="ax-quote-timeline">
          <strong>{open === "car" ? "Every quote on this car" : "Every quote for this customer"}</strong>
          {rows.map((r) => (
            <p key={r.id}>{r.scope.coverage}{r.id === quote.id ? " \u00b7 this quote" : ""} \u00b7 {QUOTE_PHASE_LABEL[r.phase]}{r.offer ? ` \u00b7 \u20b9${(r.offer.totalPaise / 100).toLocaleString("en-IN")}` : ""}</p>
          ))}
        </div>
      ) : <p className="ax-note">{open === "car" ? "No other quote on this car yet." : "No other quote for this customer yet."}</p>) : null}
    </div>
  );
}
