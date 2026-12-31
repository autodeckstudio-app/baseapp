import { collection, query, where, onSnapshot, type Unsubscribe } from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import { db, functions } from "./firebase";
import { SUBCOLLECTIONS } from "@autodeck/database";
import type { Protection, ProtectionCosmeticKind } from "@autodeck/core";

export function listenToVehicleProtections(
  vehicleId: string,
  tenantId: string,
  customerId: string,
  onData: (protections: Protection[]) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  const q = query(
    collection(db, SUBCOLLECTIONS.vehicleProtections(vehicleId)),
    where("tenantId", "==", tenantId),
    where("customerId", "==", customerId),
  );
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => d.data() as Protection)),
    onError,
  );
}

export type MyProtectionKind = ProtectionCosmeticKind;

export type CreateMyProtectionInput = {
  vehicleId: string;
  kind: MyProtectionKind;
  /** Stable client-generated identity; retries reuse it and never duplicate. */
  declarationId: string;
  provider?: string;
  warrantyYears?: number;
  startDate?: string; // YYYY-MM-DD
  notes?: string;
};

export type UpdateMyProtectionInput = {
  vehicleId: string;
  protectionId: string;
  /** Monotonic revision the edit is based on (server rejects a stale base
   *  truthfully). null is the explicit repair election for a legacy record
   *  with no revision yet - send only after re-reading the latest record. */
  expectedRevision: number | null;
  /** Required with expectedRevision null (legacy repair election): the
   *  updatedAt of the record actually edited from. The server checks it
   *  against the stored record in-transaction; a mismatch fails closed
   *  instead of normalizing over unseen changes. */
  legacyBaseUpdatedAt?: string | null;
  provider?: string | null;
  warrantyYears?: number | null;
  startDate?: string | null;
  notes?: string | null;
};

export async function createMyProtection(input: CreateMyProtectionInput): Promise<Protection> {
  const fn = httpsCallable<CreateMyProtectionInput, { protection: Protection }>(functions, "createMyProtection");
  const result = await fn(input);
  return result.data.protection;
}

export async function updateMyProtection(input: UpdateMyProtectionInput): Promise<void> {
  const fn = httpsCallable<UpdateMyProtectionInput, { protectionId: string }>(functions, "updateMyProtection");
  await fn(input);
}
