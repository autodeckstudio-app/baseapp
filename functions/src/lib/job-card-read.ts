// The job card built on the server from the same rules the apps use: the job's lines, its services, the lines the
// customer approved, and any approved extra work.
import type { Firestore, Transaction } from "firebase-admin/firestore";
import { isAgreedWork, workParts, type ApprovalRequest, type Booking, type Service, type ServiceJob, type WorkPart } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";

export interface JobCardRead { parts: WorkPart[]; services: Service[]; approvals: ApprovalRequest[] }

/** All reads, no writes: call it before the first write of the transaction. */
export async function readJobCard(tx: Transaction, db: Firestore, job: ServiceJob): Promise<JobCardRead> {
  const [approvalsSnap, bookingSnap] = await Promise.all([
    tx.get(db.collection(COLLECTIONS.approvals()).where("jobId", "==", job.id).limit(101)),
    job.bookingId ? tx.get(db.collection(COLLECTIONS.bookings()).doc(job.bookingId)) : Promise.resolve(null),
  ]);
  const approvals = approvalsSnap.docs.map((d) => ({ ...(d.data() as ApprovalRequest), id: d.id })).filter((a) => a.tenantId === job.tenantId);
  const ids = [...new Set([job.serviceId, ...(job.lines ?? []).map((l) => l.serviceId), ...approvals.filter(isAgreedWork).map((a) => a.serviceId)])];
  const snaps = await Promise.all(ids.map((id) => tx.get(db.collection(COLLECTIONS.services()).doc(id))));
  const byId = new Map(snaps.filter((s) => s.exists).map((s) => [s.id, { ...(s.data() as Service), id: s.id }] as const));
  const booking = bookingSnap?.data() as Booking | undefined;
  const workLines = job.workLines ?? (booking?.quoteStatus === "approved" ? booking.sentQuote?.lines : undefined);
  return { parts: workParts({ serviceId: job.serviceId, lines: job.lines, workLines, checkOf: job.checkOf }, (id) => byId.get(id), approvals), services: [...byId.values()], approvals };
}
