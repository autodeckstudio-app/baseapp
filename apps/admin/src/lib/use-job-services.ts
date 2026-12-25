import { useEffect, useState } from "react";
import type { Service, ServiceJob } from "@autodeck/core";
import { getService } from "./bookings-service";

/** Every service on a visit, agreed extra work included. Null until they have loaded; empty when they did not. */
export function useJobServices(job: Pick<ServiceJob, "serviceId" | "lines">, extraIds: readonly string[] = []): ReadonlyMap<string, Service> | null {
  const key = [...new Set([job.serviceId, ...(job.lines ?? []).map((l) => l.serviceId), ...extraIds])].filter(Boolean).join("|");
  const [read, setRead] = useState<{ key: string; map: ReadonlyMap<string, Service> } | null>(null);
  useEffect(() => {
    let alive = true;
    const ids = key.split("|").filter(Boolean);
    void Promise.all(ids.map(async (id) => [id, await getService(id)] as const))
      .then((list) => { if (alive) setRead({ key, map: new Map(list.flatMap(([id, s]) => (s ? [[id, { ...s, id }] as const] : []))) }); })
      .catch(() => { if (alive) setRead({ key, map: new Map() }); });
    return () => { alive = false; };
  }, [key]);
  return read?.key === key ? read.map : null;
}
