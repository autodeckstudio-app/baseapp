"use client";

// Garage quotation drafted by staff (owner flow, 2 Dec 2026). The office reviews the exact revision and either
// approves it, which sends it to the customer (price = sum of lines, tax added on the server), or sends it back
// to staff with a note. Nothing here computes the price: decideQuoteDraft does.
import { useEffect, useState } from "react";
import { QUOTE_DRAFT_STATE_LABEL, QUOTE_LINE_KIND_LABEL, quoteDraftSubtotal, type QuoteDraft } from "@autodeck/core";
import { decideQuoteDraft, listenToQuoteDraft } from "../lib/bookings-service";
import { formatPaise } from "../lib/format";
import { readableErrorMessage } from "@autodeck/ui/readable-error";

const plainError = (e: unknown, fallback: string) => readableErrorMessage(e instanceof Error ? e.message : undefined, fallback) ?? fallback;

export function StaffQuoteDraftPanel({ bookingId, quoteStatus }: { bookingId: string; quoteStatus: string | undefined }) {
  const [draft, setDraft] = useState<{ id: string; value: QuoteDraft | null } | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<"send" | "return" | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    setDraft(null); setNote(""); setError(null);
    return listenToQuoteDraft(bookingId, (value) => setDraft({ id: bookingId, value }), () => setError("The staff quotation could not load."));
  }, [bookingId]);
  const d = draft?.id === bookingId ? draft.value : null;
  if (!d) return error ? <p className="ax-note" role="alert">{error}</p> : null;
  const deciding = d.state === "with_office" && quoteStatus !== "approved";

  async function decide(decision: "send" | "return") {
    if (!d || busy) return;
    if (decision === "return" && !note.trim()) { setError("Say what staff should change."); return; }
    setBusy(decision); setError(null);
    try {
      await decideQuoteDraft({ bookingId, revision: d.revision, decision, ...(decision === "return" ? { note: note.trim() } : {}) });
      setNote("");
    } catch (e) {
      setError(plainError(e, "The decision did not save. Try again."));
    } finally { setBusy(null); }
  }

  return (
    <div style={{ marginTop: 12, display: "grid", gap: 8 }}>
      <div className="kv"><span>Staff quotation · version {d.revision}</span><span>{QUOTE_DRAFT_STATE_LABEL[d.state]}</span></div>
      <p className="ax-note" style={{ whiteSpace: "pre-wrap" }}><strong>Findings:</strong> {d.findings}</p>
      {d.lines.map((l, i) => <div key={i} className="kv"><span>{QUOTE_LINE_KIND_LABEL[l.kind]} · {l.label}</span><span>{formatPaise(l.amountPaise)}</span></div>)}
      <div className="kv"><span><strong>Subtotal before GST</strong></span><span><strong>{formatPaise(quoteDraftSubtotal(d.lines))}</strong></span></div>
      {d.state === "returned" && d.returnNote ? <p className="ax-note">Sent back: {d.returnNote}</p> : null}
      {deciding ? (
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <button type="button" className="ax-button ax-button--primary" disabled={!!busy} onClick={() => void decide("send")}>{busy === "send" ? "Sending…" : "Approve and send to customer"}</button>
          <input className="ax-input" placeholder="What should staff change?" value={note} onChange={(e) => setNote(e.target.value)} />
          <button type="button" className="ax-button" disabled={!!busy} onClick={() => void decide("return")}>{busy === "return" ? "Sending back…" : "Send back to staff"}</button>
        </div>
      ) : null}
      {error ? <p className="ax-note" role="alert">{error}</p> : null}
    </div>
  );
}
