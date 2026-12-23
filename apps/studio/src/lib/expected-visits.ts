import { httpsCallable } from "firebase/functions";
import { randomUUID } from "expo-crypto";
import { functions } from "./firebase";
import type { VisitRequestRead } from "@autodeck/core";

export async function getExpectedVisits(studioId: string, day?: string) {
  return (await httpsCallable<unknown, { day: string; requests: VisitRequestRead[] }>(functions, "getExpectedVisits")({ studioId, ...(day ? { day } : {}) })).data;
}
export async function markExpectedVisit(row: VisitRequestRead, action: "arrived" | "no_show") {
  return (await httpsCallable<unknown, VisitRequestRead>(functions, "updateVisitRequest")({ id: row.id, expectedVersion: row.version, operationId: randomUUID(), action })).data;
}
/** The walk-in screen, filled in with the planned customer, car and services. */
export function walkinFromVisit(row: VisitRequestRead) {
  return { pathname: "/(tabs)/walkin" as const, params: { customerId: row.customerId, vehicleId: row.vehicleId, services: row.lines.map((l) => l.serviceId).join(",") } };
}
export async function getVisitPhotoUrl(visitId: string): Promise<string> {
  return (await httpsCallable<unknown, { url: string }>(functions, "getPrivateFileUrl")({ kind: "visitPhoto", id: visitId })).data.url;
}
