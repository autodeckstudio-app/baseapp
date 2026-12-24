"use client";

// A garage price written by the team. The office reviews that exact version and either sends it to the customer
// (the server adds it up) or sends it back with a note.
import { useEffect, useState } from "react";
import { QUOTE_DRAFT_STATE_LABEL, type QuoteDraft } from "@autodeck/core";
import { Note } from "../experience/office-kit";
import { PriceLines, SendBack } from "../experience/quote-panels";
import { Said, useSaving } from "../experience/use-saving";
import { decideQuoteDraft, listenToQuoteDraft } from "../lib/bookings-service";

export function StaffQuoteDraftPanel({ bookingId, quoteStatus }: { bookingId: string; quoteStatus: string | undefined }) {
  const [draft, setDraft] = useState<{ id: string; value: QuoteDraft | null } | null>(null);
  const [failed, setFailed] = useState(false);
  const { busy, said, run } = useSaving();
  useEffect(() => {
    setDraft(null); setFailed(false);
    return listenToQuoteDraft(bookingId, (value) => setDraft({ id: bookingId, value }), () => setFailed(true));
  }, [bookingId]);
  const d = draft?.id === bookingId ? draft.value : null;
  if (!d) return failed ? <p className="of-error" role="alert">The price from the team could not load.</p> : null;
  const decide = (decision: "send" | "return", note?: string) => { if (!busy) void run(() => decideQuoteDraft({ bookingId, revision: d.revision, decision, ...(note ? { note } : {}) }), decision === "send" ? "Sent to the customer." : "Sent back to the team."); };
  return (
    <div className="of-write">
      <Note title={`From the team, ${QUOTE_DRAFT_STATE_LABEL[d.state].toLowerCase()}`}>{d.findings}</Note>
      <PriceLines lines={d.lines} />
      {d.state === "returned" && d.returnNote ? <p className="of-soft">Sent back: {d.returnNote}</p> : null}
      {d.state === "with_office" && quoteStatus !== "approved" ? <><button type="button" className="of-go" disabled={busy} onClick={() => decide("send")}>{busy ? "Sending" : "Send to the customer"}</button><SendBack busy={busy} onSend={(note) => decide("return", note)} /></> : null}
      <Said said={said} />
    </div>
  );
}
