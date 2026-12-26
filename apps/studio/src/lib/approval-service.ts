import { alignedCustomerServices } from "@autodeck/core";
import { httpsCallable } from "firebase/functions";
import { collection, query, where, orderBy, onSnapshot, type Unsubscribe } from "firebase/firestore";
import { db, functions } from "./firebase";
import { COLLECTIONS } from "@autodeck/database";
import type { ApprovalRequest, Service, Supply, VehicleCategory } from "@autodeck/core";

type CreateApprovalInput = { jobId: string; photos?: string[] } & ({ carSize: VehicleCategory } | { reason: string; serviceId: string } | { reason: string;  lines: { kind: "part" | "labour"; label: string; amountPaise: number }[]; workMinutes?: number });
/** `asked` is false when the car size was saved at once because nothing more is to pay. */
type CreateApprovalOutput = { approvalId: string; asked: boolean; lessPaise?: number; refundPaise?: number };

type CancelApprovalInput = { approvalId: string };
type CancelApprovalOutput = { approvalId: string };

export async function createApproval(input: CreateApprovalInput): Promise<CreateApprovalOutput> {
  const fn = httpsCallable<CreateApprovalInput, CreateApprovalOutput>(functions, "createApproval");
  const result = await fn(input);
  return result.data;
}

export async function cancelApproval(approvalId: string): Promise<CancelApprovalOutput> {
  const fn = httpsCallable<CancelApprovalInput, CancelApprovalOutput>(functions, "cancelApproval");
  const result = await fn({ approvalId });
  return result.data;
}

/** The customer has no app and said it here or on the phone. */
export async function answerForCustomer(approvalId: string, decision: "approved" | "rejected"): Promise<void> {
  await httpsCallable(functions, "respondToApproval")({ approvalId, decision, forCustomer: true });
}

// Filters by jobId + tenantId — the /approvals rule requires
// ownTenant(resource.data) unconditionally, so the list query needs
// tenantId constrained by an equality filter it can verify statically.
export function listenToApprovalsForJob(
  jobId: string,
  tenantId: string,
  onData: (approvals: ApprovalRequest[]) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  const q = query(
    collection(db, COLLECTIONS.approvals()),
    where("jobId", "==", jobId),
    where("tenantId", "==", tenantId),
    orderBy("createdAt", "desc"),
  );
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => d.data() as ApprovalRequest)),
    onError,
  );
}

// Studio-wide pending approvals — one listener for the whole Bay Board,
// cross-referenced client-side by jobId, rather than a listener per job.
// No client-side lazy correction for past-expiry approvals here (unlike
// respondToApproval, which re-checks on the customer's actual response
// path) — this list is kept accurate instead by the daily
// expireStaleApprovalsScheduled sweep flipping status server-side, so a
// stale approval drops out of this query within at most ~24h even if no
// customer ever responds to it.
export function listenToPendingApprovalsForStudio(
  tenantId: string,
  studioId: string,
  onData: (approvals: ApprovalRequest[]) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  const q = query(
    collection(db, COLLECTIONS.approvals()),
    where("tenantId", "==", tenantId),
    where("studioId", "==", studioId),
    where("status", "==", "pending"),
  );
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => d.data() as ApprovalRequest)),
    onError,
  );
}

type GetServiceCatalogueOutput = { services: Service[] };

export async function getActiveServices(options?:{catalogueOnly?:boolean}): Promise<Service[]> {
  const fn = httpsCallable<Record<string, never>, GetServiceCatalogueOutput>(functions, "getServiceCatalogue");
  const result = await fn({});
  return options?.catalogueOnly===false?result.data.services.filter(s=>s.active):alignedCustomerServices(result.data.services).filter(s=>s.catalogueEntryKind!=='enquiry');
}

/** Accepted, price-safe publication for new work, also when Admin signs in to Studio. */
export async function getPublishedServices():Promise<{services:Service[];publishId:string|null;supply:Record<string,Supply>}>{
 const result=await httpsCallable<{staffPublication:true},{services:Service[];supply?:Record<string,Supply>;cataloguePublication?:{publishId:string}}>(functions,'getServiceCatalogue')({staffPublication:true});
 return {services:alignedCustomerServices(result.data.services).filter(s=>s.catalogueEntryKind!=='enquiry'),publishId:result.data.cataloguePublication?.publishId??null,supply:result.data.supply??{}};
}
