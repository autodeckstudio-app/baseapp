"use client";
// Office to customer app message. Saved in the audit log as the record; the customer gets it as a notification.
import { useState } from "react";
import { httpsCallable } from "firebase/functions";
import { functions } from "../lib/firebase";

export function CustomerMessage({ customerId, onApp }: { customerId: string; onApp: boolean }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  if (!onApp) return <section className="ax-panel"><span className="ax-label">Message</span><p className="ax-note">This customer is not on the app yet. Call or WhatsApp them.</p></section>;
  async function send() {
    setBusy(true); setMsg(null);
    try { await httpsCallable(functions, "sendCustomerMessage")({ customerId, text: text.trim() }); setText(""); setMsg("Sent to the customer's app."); }
    catch (e) { setMsg(e instanceof Error && e.message ? e.message : "Not sent. Try again."); }
    finally { setBusy(false); }
  }
  return (
    <section className="ax-panel">
      <span className="ax-label">Send a message</span>
      <textarea className="ax-input" rows={3} maxLength={500} placeholder="For example: Your car is ready. We are open till 8 pm." value={text} onChange={(e) => setText(e.target.value)} style={{ width: "100%", marginTop: 8 }} />
      <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 8 }}>
        <button type="button" className="ax-button ax-button--primary" disabled={busy || text.trim().length < 2} onClick={() => void send()}>Send to app</button>
        {msg ? <span className="ax-note" role="status">{msg}</span> : null}
      </div>
    </section>
  );
}
