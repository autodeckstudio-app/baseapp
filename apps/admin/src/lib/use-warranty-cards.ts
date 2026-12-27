import { useCallback, useEffect, useState } from "react";
import { collection, getDocs, onSnapshot, query, where } from "firebase/firestore";
import { COLLECTIONS, SUBCOLLECTIONS } from "@autodeck/database";
import { olderOnCar, warrantyFaces, warrantyViews, workParts, type ApprovalRequest, type Booking, type Protection, type SavedWarrantyTerms, type ServiceJob, type Warranty, type WarrantyCardView, type WarrantyFace } from "@autodeck/core";
import { db } from "./firebase";
import { getStudioConfig } from "./studio-service";
import { useJobServices } from "./use-job-services";

export interface JobWarranty { views: WarrantyCardView[]; faces: WarrantyFace[]; /** Older film or coating this car still had when it came. */ older: Protection[]; refresh: () => void }

/** The warranty cards of one visit: a preview filled from the job until the car goes home, then the cards the customer holds. */
export function useWarrantyCards(job: ServiceJob | null | undefined, approvals: ApprovalRequest[], booking: Booking | null): JobWarranty {
  const agreed = approvals.filter((a) => a.status === "approved");
  const services = useJobServices(job ?? { serviceId: "" }, agreed.map((a) => a.serviceId));
  const [terms, setTerms] = useState<SavedWarrantyTerms | null>(null);
  const [given, setGiven] = useState<Warranty[]>([]);
  const [records, setRecords] = useState<Protection[]>([]);
  const [read, setRead] = useState(0);
  const { id, tenantId, studioId, vehicleId } = job ?? {}, ready = job?.status === "READY_FOR_DELIVERY";
  useEffect(() => {
    let alive = true;
    setTerms(null);
    if (studioId) void getStudioConfig(studioId).then((c) => { if (alive) setTerms(c?.warrantyTerms ?? {}); }, () => { if (alive) setTerms(null); });
    return () => { alive = false; };
  }, [studioId, read]);
  useEffect(() => {
    setGiven([]);
    if (!id || !tenantId) return undefined;
    return onSnapshot(query(collection(db, COLLECTIONS.warranties()), where("tenantId", "==", tenantId), where("jobId", "==", id)), (s) => setGiven(s.docs.map((d) => ({ ...(d.data() as Warranty), id: d.id }))), () => setGiven([]));
  }, [id, tenantId]);
  useEffect(() => {
    let alive = true;
    setRecords([]);
    if (ready && vehicleId && tenantId) void getDocs(query(collection(db, SUBCOLLECTIONS.vehicleProtections(vehicleId)), where("tenantId", "==", tenantId))).then((s) => { if (alive) setRecords(s.docs.map((d) => ({ ...(d.data() as Protection), id: d.id }))); }, () => undefined);
    return () => { alive = false; };
  }, [ready, vehicleId, tenantId]);
  const refresh = useCallback(() => setRead((n) => n + 1), []);
  if (!job || job.checkOf || job.status === "CANCELLED" || !services || !terms) return { views: [], faces: [], older: [], refresh };
  const workLines = job.workLines ?? (booking?.quoteStatus === "approved" ? booking.sentQuote?.lines : undefined);
  const faces = warrantyFaces(workParts({ serviceId: job.serviceId, lines: job.lines, checkOf: job.checkOf, workLines }, (s) => services.get(s), approvals), job.fitted, (s) => services.get(s), terms);
  return { views: warrantyViews(faces, given, terms, job.status === "DELIVERED"), faces, older: olderOnCar(records, faces, job.fitted), refresh };
}
