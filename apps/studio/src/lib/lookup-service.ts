import { collection, query, where, orderBy, onSnapshot, type Unsubscribe } from "firebase/firestore";
import { db } from "./firebase";
import { COLLECTIONS } from "@autodeck/database";
import type { Customer, Vehicle, ServiceJob } from "@autodeck/core";
import { customerMatches, liveRecords, normalizePlate, plateIndex } from "@autodeck/core";


// Job history scoped to tenant + THIS studio — "relevant to studio", not
// every studio in the tenant (V1 has one studio, but the query is scoped
// correctly for when that's no longer true).
export function listenToJobsForCustomerAtStudio(
  tenantId: string,
  studioId: string,
  customerId: string,
  onData: (jobs: ServiceJob[]) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  const q = query(
    collection(db, COLLECTIONS.jobs()),
    where("tenantId", "==", tenantId),
    where("studioId", "==", studioId),
    where("customerId", "==", customerId),
    orderBy("createdAt", "desc"),
  );
  return onSnapshot(q, (snap) => onData(snap.docs.map((d) => d.data() as ServiceJob)), onError);
}

export function listenToJobsForVehicleAtStudio(
  tenantId: string,
  studioId: string,
  vehicleId: string,
  onData: (jobs: ServiceJob[]) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  const q = query(
    collection(db, COLLECTIONS.jobs()),
    where("tenantId", "==", tenantId),
    where("studioId", "==", studioId),
    where("vehicleId", "==", vehicleId),
    orderBy("createdAt", "desc"),
  );
  return onSnapshot(q, (snap) => onData(snap.docs.map((d) => d.data() as ServiceJob)), onError);
}

/** Every customer and car on file. Search runs on this, so it is never cut short: a cap would make people impossible to find. */
export interface CustomerDirectory { customers: Customer[]; vehicles: Vehicle[]; plates: Map<string, string[]> }

/** Live, so someone added in Office or in the customer app shows here at once. */
export function listenToDirectory(tenantId: string, onData: (d: CustomerDirectory) => void, onError: (err: Error) => void): Unsubscribe {
  let customers: Customer[] | null = null, vehicles: Vehicle[] | null = null;
  const tell = () => { if (customers && vehicles) onData({ customers, vehicles, plates: plateIndex(vehicles) }); };
  const all = (name: string) => query(collection(db, name), where("tenantId", "==", tenantId));
  const stops = [
    onSnapshot(all(COLLECTIONS.customers()), (s) => { customers = liveRecords<Customer>(s.docs).sort((a, b) => (a.name ?? "").localeCompare(b.name ?? "", "en", { sensitivity: "base" })); tell(); }, onError),
    onSnapshot(all(COLLECTIONS.vehicles()), (s) => { vehicles = liveRecords<Vehicle>(s.docs); tell(); }, onError),
  ];
  return () => stops.forEach((stop) => stop());
}

/** Name, phone (+91, 0 or spaced), email or number plate. An empty search shows everyone. */
export function filterDirectory(dir: CustomerDirectory, rawQuery: string): Customer[] {
  return dir.customers.filter((c) => customerMatches(c, rawQuery, dir.plates));
}

/** Cars whose plate contains the typed text, ignoring spaces, dashes and case. */
export function carsByPlate(dir: CustomerDirectory, rawQuery: string): Vehicle[] {
  const target = normalizePlate(rawQuery);
  return target.length < 2 ? [] : dir.vehicles.filter((v) => normalizePlate(v.registrationNumber ?? "").includes(target));
}
