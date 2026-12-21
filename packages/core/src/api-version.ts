// Contract version between the backend and every app (standard: an app that
// is behind is told to update instead of silently breaking).
//
// API_VERSION is baked into each app build and into the functions build.
// Bump it in the same pull request that changes a callable's request or
// response in a way an older app cannot handle. After the new functions and
// apps are live, raise MIN_CLIENT_API_VERSION so older apps show "Update".

export const API_VERSION = 1;
export const MIN_CLIENT_API_VERSION = 1;

export type BackendFeature = "store" | "staffDocuments";

export interface BackendInfo {
  apiVersion: number;
  minClientApiVersion: number;
  features?: Record<BackendFeature, boolean>;
}

/**
 * True only when the backend answered clearly that this launch switch is off.
 * No answer, an older backend without `features`, or anything unclear is false,
 * so the app makes its call as before and the server stays the judge.
 */
export function backendFeatureOff(info: unknown, feature: BackendFeature): boolean {
  if (!info || typeof info !== "object") return false;
  const features = (info as { features?: unknown }).features;
  if (!features || typeof features !== "object") return false;
  return (features as Record<string, unknown>)[feature] === false;
}

/** True only when the backend answered clearly and this app is older than it serves. */
export function clientMustUpdate(info: unknown, clientApiVersion: number = API_VERSION): boolean {
  if (!info || typeof info !== "object") return false;
  const min = (info as { minClientApiVersion?: unknown }).minClientApiVersion;
  return typeof min === "number" && Number.isInteger(min) && clientApiVersion < min;
}
