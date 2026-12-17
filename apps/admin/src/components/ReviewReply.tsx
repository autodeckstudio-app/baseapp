"use client";
// Office reply under a customer's review. The customer sees it on the visit and gets an app alert.
// A low rating with no reply opens with the reply box showing.
import { useState } from "react";
import { httpsCallable } from "firebase/functions";
import { functions } from "../lib/firebase";

export function ReviewReply({ reviewId, reply, startOpen = false, who, phone, visitHref }: {
  reviewId: string;
  reply: { text: string; at: string } | null | undefined;
  startOpen?: boolean;
  who?: string | null;
  phone?: string | null;
  visitHref?: string | null;
}) {
  const [open, setOpen] = useState(startOpen && !reply);
  const [text, setText] = useState(reply?.text ?? "");
  const [sent, setSent] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const shown = sent ?? reply?.text ?? null;
  async function send() {
    setBusy(true); setMsg(null);
    try { await httpsCallable(functions, "replyToReview")({ reviewId, text: text.trim() }); setSent(text.trim()); setOpen(false); }
    catch (e) { setMsg(e instanceof Error && e.message ? e.message : "Not sent. Try again."); }
    finally { setBusy(false); }
  }
  const links = (
    <>
      {phone ? <a className="ax-rev-link" href={`tel:${phone}`}>Call {who ?? "them"}</a> : null}
      {visitHref ? <a className="ax-rev-link" href={visitHref}>Open visit</a> : null}
    </>
  );
  return (
    <div className="ax-rev-reply">
      {shown && !open ? (
        <>
          <p className="ax-rev-sent"><span className="ax-shift-tag is-working">Replied</span> {shown}</p>
          <div className="ax-rev-actions"><button type="button" className="ax-rev-link" onClick={() => { setText(shown); setOpen(true); setMsg(null); }}>Edit reply</button>{links}</div>
        </>
      ) : open ? (
        <>
          <textarea className="ax-rev-box" rows={3} maxLength={500} value={text} onChange={(e) => setText(e.target.value)} placeholder={`Write a reply. ${who ?? "The customer"} sees it in the app.`} aria-label="Reply" />
          <div className="ax-rev-actions">
            <button type="button" className="ax-rev-send" disabled={busy || text.trim().length < 2} onClick={() => void send()}>{busy ? "Sending" : "Send reply"}</button>
            {links}
            {!startOpen || shown ? <button type="button" className="ax-rev-link" onClick={() => setOpen(false)}>Cancel</button> : null}
          </div>
        </>
      ) : (
        <div className="ax-rev-actions"><button type="button" className="ax-rev-link" onClick={() => { setOpen(true); setMsg(null); }}>Reply</button>{links}</div>
      )}
      {msg ? <p className="ax-note" role="status">{msg}</p> : null}
    </div>
  );
}
