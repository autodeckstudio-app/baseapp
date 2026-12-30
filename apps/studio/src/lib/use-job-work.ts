// The job card's state on this phone: the car's parts, what is ticked, and one way to save. A tick shows at once and
// goes back if the save fails.
import { useEffect, useMemo, useState } from "react";
import { workFocus, workParts, type ApprovalRequest, type Booking, type FittedWork, type Service, type ServiceJob, type WorkPart, type WorkTicks } from "@autodeck/core";
import { onItsWay } from "./on-its-way";
import { saveJobWork, type JobWorkInput } from "./studio-service";

export interface JobWork {
  parts: WorkPart[]; ticks: WorkTicks; fitted: Record<string, FittedWork>; focus: ReturnType<typeof workFocus>; error: string | null;
  /** Saves and returns the job's new version, or null when it did not save. */
  save: (input: Omit<JobWorkInput, "jobId">) => Promise<string | null>;
  /** Waits for a tick still on its way: the job's new version, null when it did not save, undefined when nothing was saved here. */
  settled: () => Promise<string | null | undefined>;
}

export function useJobWork(job: ServiceJob | null, services: ReadonlyMap<string, Service> | null, approvals: ApprovalRequest[], booking: Booking | null): JobWork | null {
  const [held, setHeld] = useState<{ jobId: string; steps: Record<string, boolean> }>({ jobId: "", steps: {} });
  const [error, setError] = useState<string | null>(null);
  const jobId = job?.id ?? "", saved = job?.workSteps;
  // One per car.
  const way = useMemo(() => onItsWay(), [jobId]);
  // The live record caught up: drop what it now says itself.
  useEffect(() => {
    setHeld((h) => {
      const left = Object.entries(h.steps).filter(([id, on]) => on !== (saved?.[id] !== undefined && saved[id]!.waiting === undefined));
      return h.jobId === jobId && left.length === Object.keys(h.steps).length ? h : { jobId, steps: h.jobId === jobId ? Object.fromEntries(left) : {} };
    });
  }, [jobId, saved]);
  const workLines = job?.workLines ?? (booking?.quoteStatus === "approved" ? booking.sentQuote?.lines : undefined);
  const parts = useMemo(() => (job && services ? workParts({ serviceId: job.serviceId, lines: job.lines, workLines, checkOf: job.checkOf }, (id) => services.get(id), approvals) : null), [job?.serviceId, job?.lines, workLines, services, approvals]);
  if (!job || !parts) return null;
  const ticks: WorkTicks = { ...(saved ?? {}) };
  if (held.jobId === job.id) for (const [id, on] of Object.entries(held.steps)) { if (!on) delete ticks[id]; else if (!ticks[id] || ticks[id]!.waiting !== undefined) ticks[id] = { at: "", by: "", byName: "" }; }
  const fitted = job.fitted ?? {};
  const send = async (input: Omit<JobWorkInput, "jobId">) => {
    const mine = Object.fromEntries([...(input.tick ?? []).map((id) => [id, true] as const), ...(input.untick ?? []).map((id) => [id, false] as const)]);
    setError(null);
    setHeld((h) => ({ jobId: job.id, steps: { ...(h.jobId === job.id ? h.steps : {}), ...mine } }));
    try { return (await saveJobWork({ jobId: job.id, ...input })).updatedAt; }
    catch (e) {
      setHeld((h) => ({ ...h, steps: Object.fromEntries(Object.entries(h.steps).filter(([id]) => !(id in mine))) }));
      setError(e instanceof Error && e.message && !/internal/i.test(e.message) ? e.message : "Not saved. Try again.");
      return null;
    }
  };
  return {
    parts, ticks, fitted, focus: workFocus(parts, ticks, fitted), error,
    save: (input) => way.add(send(input)),
    settled: way.settled,
  };
}
