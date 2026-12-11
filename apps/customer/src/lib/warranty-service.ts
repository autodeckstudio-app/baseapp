import { collection, query, where, orderBy, onSnapshot, type Unsubscribe } from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import { db, functions } from "./firebase";
import { COLLECTIONS } from "@autodeck/database";
import type { Warranty } from "@autodeck/core";

export function listenToVehicleWarranties(
  vehicleId: string,
  tenantId: string,
  customerId: string,
  onData: (warranties: Warranty[]) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  const q = query(
    collection(db, COLLECTIONS.warranties()),
    where("vehicleId", "==", vehicleId),
    where("tenantId", "==", tenantId),
    where("customerId", "==", customerId),
    orderBy("sealedAt", "desc"),
  );
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => d.data() as Warranty)),
    onError,
  );
}

/** A 10-minute private link to the brand e-warranty card staff attached to this warranty. */
export async function warrantyCertificateUrl(warrantyId: string): Promise<string> {
  const { data } = await httpsCallable<{ warrantyId: string }, { url: string }>(functions, "getWarrantyCertificateUrl")({ warrantyId });
  return data.url;
}
