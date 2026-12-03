"use client";
// Prices staff wrote after checking a garage car. Open one to check it and send it to the customer, or send it back.
import { useEffect, useState } from "react";
import Link from "next/link";
import { PageHead } from "../../../experience/Office";
import { useAdminAuth } from "../../../lib/auth-context";
import { formatPaise } from "../../../lib/format";
import { listenToGaragePrices, type GaragePriceRow } from "../../../lib/office-queues";

const ago = (iso: string) => { const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 6e4)); return m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`; };

export default function GaragePricesPage() {
  const { claims } = useAdminAuth();
  const [rows, setRows] = useState<GaragePriceRow[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!claims) return;
    setError("");
    return listenToGaragePrices(claims.tenantId, setRows, () => { setError("Garage prices could not load. Refresh to try again."); setRows([]); });
  }, [claims]);
  return (
    <main className="ax-page">
      <PageHead eyebrow="Cars" title="Garage prices to approve" />
      <p className="ax-note">Staff checked the car and wrote a price. Check it, then send it to the customer or send it back with a note. Oldest first.</p>
      {error ? <p role="alert" className="ax-note">{error}</p> : null}
      {rows === null && !error ? <p className="ax-note">Loading…</p> : null}
      {rows && !rows.length && !error ? <section className="ax-empty"><p className="ax-title">Nothing waiting</p><p>New prices from staff show here.</p></section> : null}
      {rows?.map(({ draft, car, subtotalPaise }) => (
        <section key={draft.id} className="ax-panel" style={{ marginTop: 16, display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ minWidth: 0 }}>
            <strong>{car}</strong>
            <p className="ax-note" style={{ margin: "4px 0 0" }}>{draft.lines.length} {draft.lines.length === 1 ? "line" : "lines"} · {formatPaise(subtotalPaise)} before tax · price {draft.revision} · {ago(draft.submittedAt)}</p>
            {draft.findings ? <p className="ax-note" style={{ margin: "4px 0 0" }}>Found: {draft.findings}</p> : null}
          </div>
          <Link className="ax-button ax-button--primary" href={`/bookings/${draft.bookingId}`}>Check and send</Link>
        </section>
      ))}
    </main>
  );
}
