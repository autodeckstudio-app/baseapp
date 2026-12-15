"use client";
// Office reply under a customer's review. The customer sees it on the visit and gets an app alert.
import { useState } from "react";
import { httpsCallable } from "firebase/functions";
import { functions } from "../lib/firebase";

export function ReviewReply({ reviewId, reply }: { reviewId: string; reply: { text: string; at: string } | null | undefined }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(reply?.text ?? "");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  async function send() {
    setBusy(true); setMsg(null);
    try { await httpsCallable(functions, "replyToReview")({ reviewId, text: text.trim() }); setOpen(false); setMsg("Reply sent."); }
    catch (e) { setMsg(e instanceof Error && e.message ? e.message : "Not sent. Try again."); }
    finally { setBusy(false); }
  }
  return (
    <div style={{ width: "100%" }}>
      {reply && !open ? <p style={{ margin: "8px 0 0", paddingLeft: 12, borderLeft: "2px solid var(--ad-border-subtle, #dedbd6)" }}><span className="ax-note">Your reply: </span>{reply.text}</p> : null}
      {open ? (
        <div style={{ marginTop: 8 }}>
          <textarea className="ax-input" rows={2} maxLength={500} value={text} onChange={(e) => setText(e.target.value)} placeholder="Thank them, or say how you will put it right." style={{ width: "100%" }} />
          <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
            <button type="button" className="ax-button ax-button--primary" disabled={busy || text.trim().length < 2} onClick={() => void send()}>{busy ? "Sending…" : "Send reply"}</button>
            <button type="button" className="ax-button" onClick={() => setOpen(false)}>Cancel</button>
          </div>
        </div>
      ) : <button type="button" className="ax-button" style={{ marginTop: 8 }} onClick={() => { setOpen(true); setMsg(null); }}>{reply ? "Edit reply" : "Reply"}</button>}
      {msg ? <span className="ax-note" role="status" style={{ marginLeft: 8 }}>{msg}</span> : null}
    </div>
  );
}
