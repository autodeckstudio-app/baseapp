"use client";

import { useEffect, useState } from "react";
import { isPayLaterRequest } from "@autodeck/core";
import { useAdminAuth } from "../../../lib/auth-context";
import { ADMIN_APPROVAL_REVIEW_ENABLED } from "../../../lib/backend-features";
import { listenToOfficeRequests, respondToOfficeRequest } from "../../../lib/office-request-service";
import type { OfficeRequestRow } from "../../../lib/office-request-rules";
import { setPayLater } from "../../../lib/to-collect";
import { Note } from "../../../experience/office-kit";
import { StaffRequestsView } from "../../../experience/StaffRequestsView";

export default function OfficeRequestsPage() {
  if (!ADMIN_APPROVAL_REVIEW_ENABLED) return <div className="of-page"><h1 className="of-only-read">Staff requests</h1><Note title="Not open yet">Questions from the team will show here.</Note></div>;
  return <Review />;
}

function Review() {
  const { claims } = useAdminAuth();
  const [rows, setRows] = useState<OfficeRequestRow[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!claims) return undefined;
    setError("");
    return listenToOfficeRequests(claims.tenantId, setRows, () => { setError("Staff requests could not load. Refresh to try again."); setRows([]); });
  }, [claims]);
  // Yes to "pay later" is the one answer that changes the car: it may go home, and the question is closed with it.
  const decide = (r: OfficeRequestRow, yes: boolean, note: string) => (yes && isPayLaterRequest(r) && r.targetId ? setPayLater(r.targetId, true, note) : respondToOfficeRequest(r.id, yes ? "approved" : "rejected", note));
  return <StaffRequestsView rows={rows} error={error} decide={decide} />;
}
