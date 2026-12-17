"use client";
// Prices staff wrote after checking a garage car. Pick one, check the lines, then send it to the customer or send it back.
// Nothing here computes the price: decideQuoteDraft adds GST on the server when the quote is sent.
import { useEffect, useState } from "react";
import Link from "next/link";
import { QUOTE_LINE_KIND_LABEL } from "@autodeck/core";
import { readableErrorMessage } from "@autodeck/ui/readable-error";
import { PageHead } from "../../../experience/Office";
import { useAdminAuth } from "../../../lib/auth-context";
import { formatPaise } from "../../../lib/format";
import { decideQuoteDraft } from "../../../lib/bookings-service";
import { listenToGaragePrices, type GaragePriceRow } from "../../../lib/office-queues";
import { sentAt } from "../../../experience/garage-quotes";

export default function GaragePricesPage() {
  const { claims } = useAdminAuth();
  const [rows, setRows] = useState<GaragePriceRow[] | null>(null);
  const [error, setError] = useState("");
  const [pick, setPick] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [backOpen, setBackOpen] = useState(false);
  const [busy, setBusy] = useState<"send" | "return" | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    if (!claims) return;
    setError("");
    return listenToGaragePrices(claims.tenantId, setRows, () => { setError("Garage quotes could not load. Refresh to try again."); setRows([]); });
  }, [claims]);
  const list = rows ?? [];
  const cur = list.find((r) => r.draft.id === pick) ?? list[0] ?? null;

  function choose(id: string) { setPick(id); setNote(""); setBackOpen(false); setMsg(null); }
  async function decide(decision: "send" | "return") {
    if (!cur || busy) return;
    if (decision === "return" && !note.trim()) { setMsg("Say what staff should change."); return; }
    setBusy(decision); setMsg(null);
    try {
      await decideQuoteDraft({ bookingId: cur.draft.bookingId, revision: cur.draft.revision, decision, ...(decision === "return" ? { note: note.trim() } : {}) });
      setMsg(decision === "send" ? "Sent to the customer. They answer in the app." : "Sent back to staff.");
      setNote(""); setBackOpen(false); setPick(null);
    } catch (e) {
      setMsg(readableErrorMessage(e instanceof Error ? e.message : undefined, "That did not save. Try again.") ?? "That did not save. Try again.");
    } finally { setBusy(null); }
  }

  return (
    <main className="ax-page">
      <PageHead eyebrow="Garage" title="Garage quotes" />
      {error ? <p role="alert" className="ax-note">{error}</p> : null}
      {rows === null && !error ? <p className="ax-note">Loading</p> : null}
      {msg && !cur ? <p className="ax-note" role="status">{msg}</p> : null}
      {rows && !list.length && !error ? <section className="ax-empty"><p className="ax-title">Nothing to check</p><p>New prices from staff show here.</p></section> : null}
      {cur ? (
        <div className="ax-gq">
          <nav className="ax-gq-list" aria-label="Quotes to check">
            <p className="ax-gq-head">To check · {list.length}</p>
            {list.map((r) => (
              <button key={r.draft.id} type="button" className={`ax-gq-item${r.draft.id === cur.draft.id ? " is-on" : ""}`} aria-current={r.draft.id === cur.draft.id ? "true" : undefined} onClick={() => choose(r.draft.id)}>
                <span className="ax-gq-car">{r.car}</span>
                <span className="ax-gq-sub">{r.draft.lines.length} {r.draft.lines.length === 1 ? "line" : "lines"} · {sentAt(r.draft.submittedAt)}</span>
              </button>
            ))}
          </nav>
          <section className="ax-panel ax-gq-detail">
            <h2 className="ax-close-h">{cur.car}</h2>
            <p className="ax-gq-sub">Price {cur.draft.revision} · from staff {sentAt(cur.draft.submittedAt)}</p>
            {cur.draft.findings ? <p className="ax-gq-note">Found: {cur.draft.findings}</p> : null}
            <ul className="ax-gq-lines">
              {cur.draft.lines.map((l, i) => (
                <li key={i}><span><strong>{l.label}</strong><small>{QUOTE_LINE_KIND_LABEL[l.kind]}</small></span><span>{formatPaise(l.amountPaise)}</span></li>
              ))}
              <li className="ax-gq-total"><span>Total before GST</span><span>{formatPaise(cur.subtotalPaise)}</span></li>
            </ul>
            <p className="ax-note">GST is added when it goes to the customer.</p>
            <button type="button" className="ax-close-btn" disabled={!!busy} onClick={() => void decide("send")}>{busy === "send" ? "Sending" : "Looks right, send to customer"}</button>
            {backOpen ? (
              <div className="ax-gq-back">
                <textarea className="ax-rev-box" rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="What should staff change?" aria-label="What should staff change?" />
                <div className="ax-rev-actions">
                  <button type="button" className="ax-rev-link" disabled={!!busy} onClick={() => void decide("return")}>{busy === "return" ? "Sending back" : "Send back to staff"}</button>
                  <button type="button" className="ax-rev-link" onClick={() => setBackOpen(false)}>Cancel</button>
                </div>
              </div>
            ) : (
              <div className="ax-rev-actions">
                <button type="button" className="ax-rev-link" onClick={() => setBackOpen(true)}>Send back to staff</button>
                <Link className="ax-rev-link" href={`/bookings/${cur.draft.bookingId}`}>Open booking</Link>
              </div>
            )}
            {msg ? <p className="ax-note" role="status">{msg}</p> : null}
          </section>
        </div>
      ) : null}
    </main>
  );
}
