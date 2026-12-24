"use client";
// What customers said after a visit. Low ratings with no reply come first, so the office can answer or call.
import { useEffect, useMemo, useState } from "react";
import type { Customer } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { useAdminAuth } from "../../../lib/auth-context";
import { listenToReviews, replyToReview, type ReviewRow } from "../../../lib/office-queues";
import { useRecords } from "../../../lib/use-labels";
import { ReviewsView } from "../../../experience/ReviewsView";

const personFrom = (d: unknown) => ({ name: (d as Customer).name ?? "", phone: (d as Customer).phone ?? "" });
const nobody = () => ({ name: "", phone: "" });
export default function ReviewsPage() {
  const { claims } = useAdminAuth();
  const [rows, setRows] = useState<ReviewRow[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => (claims ? listenToReviews(claims.tenantId, setRows, () => { setError("Reviews could not load. Refresh to try again."); setRows([]); }) : undefined), [claims]);
  const people = useRecords(COLLECTIONS.customers(), useMemo(() => (rows ?? []).map((r) => r.customerId ?? ""), [rows]), personFrom, nobody);
  return <ReviewsView rows={rows} error={error} people={people} reply={replyToReview} />;
}
