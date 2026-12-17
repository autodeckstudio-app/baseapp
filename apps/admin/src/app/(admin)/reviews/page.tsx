"use client";
// Customer ratings across all visits. Low ratings with no reply come first so the office can answer or call.
import { useEffect, useState } from "react";
import type { Customer } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { PageHead } from "../../../experience/Office";
import { useAdminAuth } from "../../../lib/auth-context";
import { listenToReviews, type ReviewRow } from "../../../lib/office-queues";
import { useLabels } from "../../../lib/use-labels";
import { ReviewReply } from "../../../components/ReviewReply";
import { firstName, reviewOrder, reviewSummary } from "../../../experience/reviews";

function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

export default function ReviewsPage() {
  const { claims } = useAdminAuth();
  const [rows, setRows] = useState<ReviewRow[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!claims) return;
    return listenToReviews(claims.tenantId, setRows, () => { setError("Reviews could not load. Refresh to try again."); setRows([]); });
  }, [claims]);
  const all = rows ?? [];
  const ids = all.map((r) => r.customerId ?? "").filter(Boolean);
  const names = useLabels(COLLECTIONS.customers(), ids, (d) => (d as Customer).name || "");
  const phones = useLabels(COLLECTIONS.customers(), ids, (d) => (d as Customer).phone || "");
  const summary = reviewSummary(all);
  return (
    <main className="ax-page">
      <PageHead eyebrow="People" title="Reviews" />
      {summary ? <p className="ax-rev-summary">{summary}</p> : null}
      {error ? <p role="alert" className="ax-note">{error}</p> : null}
      {rows === null && !error ? <p className="ax-note">Loading</p> : null}
      {rows && !all.length && !error ? <section className="ax-empty"><p className="ax-title">No reviews yet</p></section> : null}
      <div className="ax-rev-list">
        {reviewOrder(all).map((r) => {
          const name = (r.customerId && names[r.customerId]) || "Customer";
          const phone = r.customerId ? phones[r.customerId] || null : null;
          const visitHref = r.bookingId ? `/bookings/${r.bookingId}` : r.jobId ? `/jobs/${r.jobId}` : null;
          return (
            <section key={r.id} className={`ax-panel ax-rev${r.rating <= 3 ? " is-low" : ""}`}>
              <h2 className="ax-rev-name">{name}</h2>
              <p className="ax-rev-meta">{r.rating} of 5 · {shortDate(r.createdAt)}</p>
              {r.comment ? <p className="ax-rev-text">“{r.comment}”</p> : <p className="ax-note">No comment left.</p>}
              <ReviewReply reviewId={r.id} reply={r.officeReply} startOpen={r.rating <= 3} who={firstName(names[r.customerId ?? ""]) } phone={phone} visitHref={visitHref} />
            </section>
          );
        })}
      </div>
    </main>
  );
}
