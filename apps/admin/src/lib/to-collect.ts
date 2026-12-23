"use client";
// Cars that went home before they were fully paid for. Every one is listed, however old: there is no day limit.
import { useEffect, useMemo, useState } from "react";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import { toCollect, type ServiceJob } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { db, functions } from "./firebase";
import { useAdminAuth } from "./auth-context";

export type ToCollect = ReturnType<typeof toCollect<ServiceJob>>;

/** null while loading. `failed` means the list could not be read, so nothing may be shown as "all paid". */
export function useToCollect(): { list: ToCollect | null; failed: boolean } {
  const { claims } = useAdminAuth();
  const [state, setState] = useState<{ tenantId: string; jobs: ServiceJob[] | null; failed: boolean } | null>(null);
  const tenantId = claims?.tenantId ?? null;
  useEffect(() => {
    if (!tenantId) return undefined;
    return onSnapshot(
      query(collection(db, COLLECTIONS.jobs()), where("tenantId", "==", tenantId), where("status", "==", "DELIVERED"), where("paymentStatus", "in", ["unpaid", "partial"])),
      (snap) => setState({ tenantId, jobs: snap.docs.map((d) => d.data() as ServiceJob), failed: false }),
      () => setState({ tenantId, jobs: null, failed: true }),
    );
  }, [tenantId]);
  const mine = state && state.tenantId === tenantId ? state : null;
  const list = useMemo(() => (mine?.jobs ? toCollect(mine.jobs) : null), [mine?.jobs]);
  return { list, failed: mine?.failed === true };
}

export async function setPayLater(jobId: string, allow: boolean, note = ""): Promise<{ duePaise: number }> {
  const r = await httpsCallable<{ jobId: string; allow: boolean; note?: string }, { duePaise: number }>(functions, "setPayLater")({ jobId, allow, ...(note.trim() ? { note: note.trim() } : {}) });
  return r.data;
}
