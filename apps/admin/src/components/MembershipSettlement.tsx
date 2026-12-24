"use client";
import { useState } from "react";
import { httpsCallable } from "firebase/functions";
import type { Booking, ServiceJob } from "@autodeck/core";
import { functions } from "../lib/firebase";
import { MEMBERSHIP_SETTLEMENT_ENABLED } from "../lib/backend-features";
export function MembershipSettlement({
  job,
  booking,
}: {
  job: ServiceJob;
  booking: Booking | null;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState<string | null>(null);
  if (!MEMBERSHIP_SETTLEMENT_ENABLED) return null;
  if (
    job.settlementKind === "membership_covered" ||
    !booking?.membershipWashUsed ||
    booking.totalAmount !== 0 ||
    job.totalAmount !== 0 ||
    job.status === "CANCELLED" ||
    ["CANCELLED", "EXPIRED"].includes(booking.status)
  )
    return null;
  return (
    <section className="of-card of-block">
      <span className="of-label">Club visit, not closed yet</span>
      <p className="of-soft">
        Uses the Club wash and makes a bill of ₹0.
      </p>
      {error ? <p role="alert">{error}</p> : null}
      <button
        className="of-btn"
        disabled={busy}
        onClick={() => {
          setBusy(true);
          setError(null);
          void httpsCallable(
            functions,
            "settleMembershipCoveredJob",
          )({ jobId: job.id })
            .catch((e) => setError(e instanceof Error ? e.message : "Could not settle this visit."))
            .finally(() => setBusy(false));
        }}
      >
        Close the Club visit
      </button>
    </section>
  );
}
