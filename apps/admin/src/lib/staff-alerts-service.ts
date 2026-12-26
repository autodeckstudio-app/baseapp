"use client";

import { collection, query, where, orderBy, limit, onSnapshot, type Unsubscribe } from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import { db, functions } from "./firebase";
import { COLLECTIONS } from "@autodeck/database";

/** The office looked at it. The server removes it and keeps a record. */
export async function clearStaffAlert(alertId: string): Promise<void> { await httpsCallable(functions, "clearStaffAlert")({ alertId }); }

export interface StaffAlert { id: string; kind: string; paymentId: string; jobId?: string; bookingId?: string; createdAt: string }

/** Read-only, persistent staff alerts. Studio staff are scoped to their own studio (the rules require it);
 * admin reads the tenant; superadmin also reads unowned captures.
 * The newest50 alerts remain live. A count note in the notice identifies the bounded view.
 * Composite indexes for scoped createdAt ordering are a separate deployment prerequisite. */
export function listenToStaffAlerts(
  scope: { tenantId: string; studioId?: string | null; role: string },
  onData: (alerts: StaffAlert[]) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  const col = collection(db, COLLECTIONS.staffAlerts());
  const q = scope.role === "studio" && scope.studioId
      ? query(col, where("tenantId", "==", scope.tenantId), where("studioId", "==", scope.studioId), orderBy("createdAt", "desc"), limit(50))
      : query(col, where("tenantId", "==", scope.tenantId), orderBy("createdAt", "desc"), limit(50));
  return onSnapshot(q, (snap) => onData(snap.docs.map((d) => d.data() as StaffAlert)), onError);
}
