import { httpsCallable } from "firebase/functions";
import { randomUUID } from "expo-crypto";
import { functions } from "./firebase";
import type { VisitRequestRead, VisitWindow, VisitWindowIssue } from "@autodeck/core";

export const visitOperationId = () => randomUUID();
export type VisitWindowDay = { day: string; windows: { window: VisitWindow; issue: VisitWindowIssue | null }[] };

export async function getVisitWindows(studioId: string) {
  return (await httpsCallable<unknown, { today: string; days: VisitWindowDay[] }>(functions, "getVisitWindows")({ studioId })).data;
}
export async function getMyVisitRequests() {
  return (await httpsCallable<unknown, { requests: VisitRequestRead[] }>(functions, "getMyVisitRequests")({})).data.requests;
}
export async function requestVisit(input: { operationId: string; studioId: string; vehicleId: string; serviceIds: string[]; day: string; window: VisitWindow; problem?: string }) {
  return (await httpsCallable<unknown, VisitRequestRead>(functions, "requestVisit")(input)).data;
}
export async function cancelVisitRequest(row: VisitRequestRead) {
  return (
    await httpsCallable<unknown, VisitRequestRead>(functions, "updateVisitRequest")({ id: row.id, expectedVersion: row.version, operationId: randomUUID(), action: "withdraw" })
  ).data;
}
