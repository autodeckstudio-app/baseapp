// Cars by id for lists that only carry a vehicle id (planned visits, bookings). Read once each and kept while the list is open.
import { useEffect, useState } from "react";
import { doc, getDoc } from "firebase/firestore";
import { COLLECTIONS } from "@autodeck/database";
import { db } from "../lib/firebase";
import { carFace, type CarFace, type VehicleLite } from "../lib/job-people";

export function useCars(ids: readonly string[], tenantId: string | null): Record<string, CarFace> {
  const key = JSON.stringify([tenantId, ...new Set(ids)].sort());
  const [found, setFound] = useState<{ key: string; cars: Record<string, CarFace> }>({ key: "", cars: {} });
  useEffect(() => {
    if (!tenantId || !ids.length) return undefined;
    let active = true;
    void Promise.all([...new Set(ids)].map(async (id) => {
      const v = await getDoc(doc(db, COLLECTIONS.vehicles(), id)).then((s) => s.data() as (VehicleLite & { tenantId?: string }) | undefined, () => undefined);
      return v?.tenantId === tenantId ? ([id, carFace(v)] as const) : null;
    })).then((rows) => { if (active) setFound({ key, cars: Object.fromEntries(rows.filter((r) => r !== null)) }); });
    return () => { active = false; };
  }, [key]); // key covers both the ids and the tenant
  return found.key === key ? found.cars : {};
}
