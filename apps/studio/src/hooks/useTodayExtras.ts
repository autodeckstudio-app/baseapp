// The other things waiting on the team today: pickups, store orders, cars waiting for a price. Each one that cannot be read is
// simply left out here; its own screen explains the problem.
import { useCallback, useEffect, useState } from "react";
import { useFocusEffect } from "expo-router";
import { collection, doc, getDoc, onSnapshot, query, where } from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import { COLLECTIONS } from "@autodeck/database";
import { pickupEligibility } from "@autodeck/core";
import { db, functions } from "../lib/firebase";
import { counterQueue, listCounterOrders } from "../lib/store-counter";
import { SERVICE_QUOTES_READY } from "../lib/service-quote-release";
import { carFace, type CarFace, type VehicleLite } from "../lib/job-people";
import { pickupRow, storeRow, type ExtraRow } from "../lib/today-extras";

type Pickup = Parameters<typeof pickupEligibility>[0] & { id: string; bookingId: string; address?: string };
type QuoteRow = { id: string; vehicle?: VehicleLite | null; service?: { name: string | null } | null };

export function useTodayExtras(tenantId: string | null, studioId: string | null): ExtraRow[] {
  const scope = `${tenantId}:${studioId}`;
  const [pickups, setPickups] = useState<{ scope: string; rows: ExtraRow[] }>({ scope: "", rows: [] });
  const [asked, setAsked] = useState<{ scope: string; rows: ExtraRow[] }>({ scope: "", rows: [] });

  useEffect(() => {
    if (!tenantId || !studioId) return undefined;
    let active = true, turn = 0;
    const stop = onSnapshot(query(collection(db, COLLECTIONS.pickupRequests()), where("tenantId", "==", tenantId), where("studioId", "==", studioId), where("status", "in", ["REQUESTED", "CONFIRMED"])), (snap) => {
      const mine = ++turn;
      void Promise.all(snap.docs.map(async (d) => {
        const r = { ...d.data(), id: d.id } as Pickup;
        const b = await getDoc(doc(db, COLLECTIONS.bookings(), r.bookingId)).then((s) => s.data() as { status?: string; vehicleSnapshot?: VehicleLite | null } | undefined, () => undefined);
        if (!pickupEligibility(r, b?.status ?? null).actionable) return null;
        return pickupRow(r, carFace(b?.vehicleSnapshot));
      })).then((rows) => { if (active && mine === turn) setPickups({ scope, rows: rows.filter((r) => r !== null) }); });
    }, () => { if (active) setPickups({ scope, rows: [] }); });
    return () => { active = false; stop(); };
  }, [tenantId, studioId, scope]);

  useFocusEffect(useCallback(() => {
    if (!studioId) return undefined;
    let active = true;
    const orders = listCounterOrders().then((r) => storeRow(counterQueue(r.orders, "")), () => null);
    const prices = SERVICE_QUOTES_READY
      ? httpsCallable<unknown, { quotes: QuoteRow[] }>(functions, "getServiceQuotes")({ studioId, phase: "inspection_arrived" }).then((r) => r.data.quotes.map((q): ExtraRow => {
        const face: CarFace = carFace(q.vehicle);
        return { key: `price:${q.id}`, paint: face.paint, title: face.name, sub: face.plate || q.service?.name || "", end: "Write price", to: "/(tabs)/service-quotes?stage=inspection_arrived" };
      }), () => [])
      : Promise.resolve([]);
    void Promise.all([orders, prices]).then(([o, p]) => { if (active) setAsked({ scope, rows: [...p, ...(o ? [o] : [])] }); });
    return () => { active = false; };
  }, [studioId, scope]));

  return [...(asked.scope === scope ? asked.rows : []), ...(pickups.scope === scope ? pickups.rows : [])];
}
