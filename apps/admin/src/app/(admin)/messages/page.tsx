"use client";
// Messages customers sent from the app, one row per customer. Open a customer to read and reply.
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { PageHead } from "../../../experience/Office";
import { useAdminAuth } from "../../../lib/auth-context";
import { conversations, loadInbox, type Conversation } from "../../../lib/messages-service";

export default function MessagesPage() {
  const { claims } = useAdminAuth();
  const [rows, setRows] = useState<Conversation[] | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(() => { setError(""); void loadInbox().then((i) => setRows(conversations(i))).catch(() => { setError("Messages could not load. Try again."); setRows([]); }); }, []);
  useEffect(() => { if (claims) load(); }, [claims, load]);
  const unread = (rows ?? []).reduce((t, r) => t + r.unread, 0);
  return (
    <main className="ax-page">
      <PageHead eyebrow="People" title="Messages" kpis={[{ label: "Unread", value: String(unread) }, { label: "Customers", value: String(rows?.length ?? 0) }]} />
      <button type="button" className="ax-button" style={{ margin: "12px 0" }} onClick={load}>Refresh</button>
      {error ? <p role="alert" className="ax-note">{error}</p> : null}
      {rows === null && !error ? <p className="ax-note">Loading…</p> : null}
      {rows && rows.length === 0 && !error ? <section className="ax-empty"><p className="ax-title">No messages yet</p><p className="ax-note">When a customer writes from the app, it shows here.</p></section> : null}
      {rows?.map((c) => (
        <Link key={c.customerId} href={`/customers/${c.customerId}#messages`} className="ax-panel" style={{ marginTop: 12, display: "flex", gap: 12, justifyContent: "space-between", alignItems: "center", textDecoration: "none", color: "inherit" }}>
          <div style={{ minWidth: 0 }}>
            <strong>{c.customerName}</strong>
            <p style={{ margin: "4px 0 0", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.last.text}</p>
            <p className="ax-note" style={{ margin: "4px 0 0" }}>{new Date(c.last.createdAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</p>
          </div>
          {c.unread ? <span className="ax-badge" aria-label={`${c.unread} unread`} style={{ background: "var(--ad-accent)", color: "var(--ad-text-on-accent)", borderRadius: 999, padding: "2px 10px", fontWeight: 600 }}>{c.unread}</span> : null}
        </Link>
      ))}
    </main>
  );
}
