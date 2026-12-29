import { useEffect, useState } from "react";
import { cardServiceIds, type ApprovalRequest, type Service, type ServiceJob } from "@autodeck/core";
import { getService } from "./bookings-service";

/** A service that is no longer there is refused, not empty. The others still count. */
const orGone = (e: unknown): null => { if ((e as { code?: string }).code === "permission-denied") return null; throw e; };

/** Every service on a visit, agreed extra work included. Null until they have loaded; empty when they did not. */
export function useJobServices(job: Pick<ServiceJob, "serviceId" | "lines">, approvals: readonly ApprovalRequest[] = []): ReadonlyMap<string, Service> | null {
  const key = cardServiceIds(job, approvals).join("|");
  const [read, setRead] = useState<{ key: string; map: ReadonlyMap<string, Service> } | null>(null);
  useEffect(() => {
    let alive = true;
    const ids = key.split("|").filter(Boolean);
    void Promise.all(ids.map(async (id) => [id, await getService(id).catch(orGone)] as const))
      .then((list) => { if (alive) setRead({ key, map: new Map(list.flatMap(([id, s]) => (s ? [[id, { ...s, id }] as const] : []))) }); })
      .catch(() => { if (alive) setRead({ key, map: new Map() }); });
    return () => { alive = false; };
  }, [key]);
  return read?.key === key ? read.map : null;
}
