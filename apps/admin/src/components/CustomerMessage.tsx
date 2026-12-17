"use client";
// The app conversation with one customer: what they wrote and what the office sent. Office replies arrive in
// the customer's app as an alert. Opening it marks the customer's messages as read.
import { useCallback, useEffect, useState } from "react";
import { httpsCallable } from "firebase/functions";
import { functions } from "../lib/firebase";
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
  if (!onApp) return <section className="ax-panel"><span className="ax-label">Message</span><p className="ax-note">This customer is not on the app yet. Call or WhatsApp them.</p></section>;
  async function send() {
    setBusy(true); setMsg(null);
    try { await httpsCallable(functions, "sendCustomerMessage")({ customerId, text: text.trim() }); setText(""); setMsg("Sent to the customer's app."); load(); }
    catch (e) { setMsg(e instanceof Error && e.message ? e.message : "Not sent. Try again."); }
    finally { setBusy(false); }
  }
  const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  return (
    <section className="ax-panel" id="messages">
      <span className="ax-label">Messages</span>
      {thread === null ? <p className="ax-note">Loading…</p> : thread.length === 0 ? <p className="ax-note">No messages yet.</p> : (
        <div style={{ display: "grid", gap: 8, margin: "8px 0", maxHeight: 360, overflowY: "auto" }}>
          {thread.map((m) => (
            <div key={m.id} style={{ justifySelf: m.from === "office" ? "end" : "start", maxWidth: "85%", padding: "8px 12px", borderRadius: 14, background: m.from === "office" ? "var(--ad-accent-haze, rgba(217,90,10,.10))" : "var(--ad-glass-fill, rgba(127,127,127,.08))" }}>
              <p style={{ margin: 0, whiteSpace: "pre-wrap" }}>{m.text}</p>
              <p className="ax-note" style={{ margin: "4px 0 0", fontSize: 11 }}>{m.from === "office" ? "Office" : "Customer"} · {when(m.createdAt)}</p>
            </div>
          ))}
        </div>
      )}
      <textarea className="ax-input" rows={3} maxLength={500} placeholder="For example: Your car is ready. We are open till 8 pm." value={text} onChange={(e) => setText(e.target.value)} style={{ width: "100%", marginTop: 8 }} />
      <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 8 }}>
        <button type="button" className="ax-button ax-button--primary" disabled={busy || text.trim().length < 2} onClick={() => void send()}>Send to app</button>
        {msg ? <span className="ax-note" role="status">{msg}</span> : null}
      </div>
    </section>
  );
}
