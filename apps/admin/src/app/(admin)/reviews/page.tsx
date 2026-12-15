"use client";
// Customer ratings across all visits. Low ratings first so the office can call back.
import { useEffect, useState } from "react";
import Link from "next/link";
import { PageHead } from "../../../experience/Office";
import { useAdminAuth } from "../../../lib/auth-context";
import { listenToReviews, type ReviewRow } from "../../../lib/office-queues";
import { ReviewReply } from "../../../components/ReviewReply";

const stars = (n: number) => "★".repeat(n) + "☆".repeat(Math.max(0, 5 - n));

export default function ReviewsPage() {
  const { claims } = useAdminAuth();
  const [rows, setRows] = useState<ReviewRow[] | null>(null);
  const [lowOnly, setLowOnly] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!claims) return;
    return listenToReviews(claims.tenantId, setRows, () => { setError("Reviews could not load. Refresh to try again."); setRows([]); });
  }, [claims]);
  const all = rows ?? [];
  const avg = all.length ? (all.reduce((t, r) => t + r.rating, 0) / all.length).toFixed(1) : "–";
  const shown = all.filter((r) => !lowOnly || r.rating <= 3);
  return (
    <main className="ax-page">
      <PageHead eyebrow="People" title="Reviews" kpis={[{ label: "Average", value: avg }, { label: "Reviews", value: String(all.length) }, { label: "3 stars or less", value: String(all.filter((r) => r.rating <= 3).length) }]} />
      <label className="ax-note" style={{ display: "flex", gap: 8, alignItems: "center", margin: "12px 0" }}><input type="checkbox" checked={lowOnly} onChange={(e) => setLowOnly(e.target.checked)} /> Show only 3 stars or less</label>
      {error ? <p role="alert" className="ax-note">{error}</p> : null}
      {rows === null && !error ? <p className="ax-note">Loading…</p> : null}
      {rows && !shown.length && !error ? <section className="ax-empty"><p className="ax-title">No reviews yet</p></section> : null}
      {shown.map((r) => (
        <section key={r.id} className="ax-panel" style={{ marginTop: 12, display: "flex", flexWrap: "wrap", gap: 12, justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ minWidth: 0 }}>
            <strong style={{ color: r.rating <= 3 ? "var(--ad-danger)" : undefined }} aria-label={`${r.rating} of 5 stars`}>{stars(r.rating)}</strong>
            <p style={{ margin: "4px 0 0" }}>{r.comment || <span className="ax-note">No comment</span>}</p>
            <p className="ax-note" style={{ margin: "4px 0 0" }}>{new Date(r.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</p>
          </div>
          {r.bookingId ? <Link className="ax-button" href={`/bookings/${r.bookingId}`}>Open visit</Link> : r.jobId ? <Link className="ax-button" href={`/jobs/${r.jobId}`}>Open visit</Link> : null}
          <ReviewReply reviewId={r.id} reply={r.officeReply} />
        </section>
      ))}
    </main>
  );
}
