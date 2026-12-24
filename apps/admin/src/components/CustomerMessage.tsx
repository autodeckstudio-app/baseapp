"use client";
// The app conversation with one customer: what they wrote and what the office sent. Office replies arrive in
// the customer's app as an alert. Opening it marks the customer's messages as read.
import { useCallback, useEffect, useState } from "react";
import { httpsCallable } from "firebase/functions";
import { functions } from "../lib/firebase";
import { Note, Sec } from "../experience/office-kit";
import { loadThread, markRead, type ThreadMessage } from "../lib/messages-service";

export function CustomerMessage({ customerId, onApp }: { customerId: string; onApp: boolean }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [thread, setThread] = useState<ThreadMessage[] | null>(null);
  const load = useCallback(() => {
    void loadThread(customerId).then((t) => { setThread(t); if (t.some((m) => m.from === "customer" && !m.officeReadAt)) void markRead(customerId).catch(() => undefined); }).catch(() => setThread([]));
  }, [customerId]);
  useEffect(() => { if (onApp) load(); }, [onApp, load]);
  if (!onApp) return <Note title="Not on the app yet">Call or WhatsApp them.</Note>;
  async function send() {
    setBusy(true); setMsg(null);
    try { await httpsCallable(functions, "sendCustomerMessage")({ customerId, text: text.trim() }); setText(""); setMsg("Sent to the customer's app."); load(); }
    catch (e) { setMsg(e instanceof Error && e.message ? e.message : "Not sent. Try again."); }
    finally { setBusy(false); }
  }
  const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  return (
    <div id="messages">
      <Sec title="Messages">
        <div className="of-card of-write">
          {thread === null ? <p className="of-soft" role="status">Loading</p> : thread.length === 0 ? <p className="of-soft">No messages yet.</p> : (
            <div className="of-thread">{thread.map((m) => <p key={m.id} data-from={m.from}>{m.text}<small>{`${m.from === "office" ? "Office" : "Customer"}, ${when(m.createdAt)}`}</small></p>)}</div>
          )}
          <textarea className="of-field" rows={2} maxLength={500} aria-label="Write to them" placeholder="Your car is ready. We are open till 8 pm." value={text} onChange={(e) => setText(e.target.value)} />
          {msg ? <p className="of-soft" role="status">{msg}</p> : null}
          <button type="button" className="of-btn" disabled={busy || text.trim().length < 2} onClick={() => void send()}>{busy ? "Sending" : "Send to their app"}</button>
        </div>
      </Sec>
    </div>
  );
}
