"use client";

import { useEffect, useState } from "react";
import { isPayLaterRequest, jobDuePaise } from "@autodeck/core";
import { useAdminAuth } from "../../../lib/auth-context";
import { ADMIN_APPROVAL_REVIEW_ENABLED } from "../../../lib/backend-features";
import { getCustomer, getVehicle } from "../../../lib/bookings-service";
import { listenToJob } from "../../../lib/jobs-service";
import { carName } from "../../../lib/office-board";
import { carLabel } from "../../../lib/office-people";
import { listenToOfficeRequests, respondToOfficeRequest } from "../../../lib/office-request-service";
import type { OfficeRequestRow } from "../../../lib/office-request-rules";
import { setPayLater } from "../../../lib/to-collect";
import { Note } from "../../../experience/office-kit";
import { StaffRequestsView, type AskedCar } from "../../../experience/StaffRequestsView";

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
  // Which car, whose, and what is still to pay: without it nobody can answer.
  const [cars, setCars] = useState<Record<string, AskedCar>>({});
  const waiting = [...new Set((rows ?? []).filter((r) => r.status === "pending" && r.targetType === "job" && r.targetId).map((r) => r.targetId!))].sort().join(",");
  useEffect(() => {
    // The name and the car are read once; the money follows the job.
    const known = new Map<string, Promise<[string, string]>>();
    const stops = (waiting ? waiting.split(",") : []).map((id) => listenToJob(id, (job) => {
      if (!job) return;
      const about = known.get(id) ?? Promise.all([
        getCustomer(job.customerId).then((c) => c?.name ?? "", () => ""),
        job.vehicleSnapshot ? carName(job) : getVehicle(job.vehicleId).then((v) => (v ? carLabel(v) : carName(job)), () => carName(job)),
      ]);
      known.set(id, about);
      void about.then(([who, car]) => setCars((all) => ({ ...all, [id]: { car, who, duePaise: jobDuePaise(job) } })));
    }, () => undefined));
    return () => stops.forEach((stop) => stop());
  }, [waiting]);
  // Yes to "pay later" is the one answer that changes the car: it may go home, and the question is closed with it.
  const decide = (r: OfficeRequestRow, yes: boolean, note: string) => (yes && isPayLaterRequest(r) && r.targetId ? setPayLater(r.targetId, true, note) : respondToOfficeRequest(r.id, yes ? "approved" : "rejected", note));
  return <StaffRequestsView rows={rows} cars={cars} error={error} decide={decide} />;
}
