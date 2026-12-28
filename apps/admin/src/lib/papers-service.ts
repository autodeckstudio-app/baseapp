"use client";

import { collection, getDocs, onSnapshot, query, where, type Unsubscribe } from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import { liveRecords, type PaperKind, type PaperVerification, type Vehicle } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { db, functions } from "./firebase";

/** Live papers feed for one studio, optionally one status bucket. */
export function listenToPapers(
  tenantId: string,
  studioId: string,
  status: "PENDING" | "VERIFIED" | "REJECTED" | null,
  onData: (papers: PaperVerification[]) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  const base = [
    where("tenantId", "==", tenantId),
    where("studioId", "==", studioId),
    ...(status ? [where("status", "==", status)] : []),
  ];
  const q = query(collection(db, COLLECTIONS.papers()), ...base);
  return onSnapshot(
    q,
    (snap) =>
      onData(
        snap.docs
          .map((d) => d.data() as PaperVerification)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          .slice(0, 200),
      ),
    onError,
  );
}

/** Customer-uploaded documents (papers collection) for one vehicle, newest first; superseded rows excluded. */
export async function getVehiclePapers(tenantId: string, vehicleId: string): Promise<PaperVerification[]> {
  // tenantId is required by the papers read rule (ownTenant(resource.data)); a vehicleId-only query is denied.
  const q = query(collection(db, COLLECTIONS.papers()), where("tenantId", "==", tenantId), where("vehicleId", "==", vehicleId));
  const snap = await getDocs(q);
  return snap.docs
    .map((d) => d.data() as PaperVerification)
    .filter((x) => !x.supersededAt)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Plate lookup so staff never type a document id. */
export async function findVehicleByPlate(
  tenantId: string,
  registrationNumber: string,
): Promise<Vehicle | null> {
  const q = query(
    collection(db, COLLECTIONS.vehicles()),
    where("tenantId", "==", tenantId),
    where("registrationNumber", "==", registrationNumber.trim().toUpperCase()),
  );
  const snap = await getDocs(q);
  return liveRecords<Vehicle>(snap.docs)[0] ?? null;
}

export async function submitPaper(input: {
  studioId: string;
  vehicleId: string;
  kind: PaperKind;
  reference: string;
  issuedOn?: string;
  expiresOn?: string;
  notes?: string;
}): Promise<{ id: string }> {
  const fn = httpsCallable<typeof input, { id: string }>(functions, "submitPaper");
  return (await fn(input)).data;
}

export async function reviewPaper(input: {
  paperId: string;
  decision: "VERIFIED" | "REJECTED";
  rejectionReason?: string;
  inspectedPlate?: string;
  originalInspected?: boolean;
}): Promise<{ id: string }> {
  const fn = httpsCallable<typeof input, { id: string }>(functions, "reviewPaper");
  return (await fn(input)).data;
}

/** Fresh, short-lived evidence read, never a stored public bearer URL. */
/** The photo of a paper, or null when none was added. */
export async function resolvePaperEvidence(paperId: string): Promise<string | null> {
 const fn = httpsCallable<{kind:"paper";id:string},{url:string|null}>(functions,"getPrivateFileUrl");
 try {
  return (await fn({kind:"paper",id:paperId})).data.url;
 } catch (err) {
  if ((err as { code?: string }).code === "functions/not-found") return null;
  throw err;
 }
}

/** Correct a document's details (studio and above). A reviewed document goes back to Needs review. */
export async function updatePaper(input: { paperId: string; reference?: string; issuedOn?: string | null; expiresOn?: string | null; notes?: string | null }): Promise<void> {
  const fn = httpsCallable<typeof input, { id: string }>(functions, "updatePaper");
  await fn(input);
}
