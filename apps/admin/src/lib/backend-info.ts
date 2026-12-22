"use client";
// One shared answer from getBackendInfo per tab: the contract version and which
// server-held launch switches are on. A screen asks skipIfOff() before calling a
// switched-off feature, so it shows the same "not open yet" state without sending a
// request the server would refuse with a 400.
import { httpsCallable } from "firebase/functions";
import { backendFeatureOff, type BackendFeature } from "@autodeck/core";
import { functions } from "./firebase";

const FRESH_MS = 10 * 60_000;
let cached: { at: number; info: Promise<unknown> } | null = null;

/** The backend's answer, asked at most once per ten minutes. A failed ask is not kept. */
export function askBackend(): Promise<unknown> {
  if (cached && Date.now() - cached.at < FRESH_MS) return cached.info;
  const info = httpsCallable(functions, "getBackendInfo")({}).then((r) => r.data);
  cached = { at: Date.now(), info };
  info.catch(() => { if (cached?.info === info) cached = null; });
  return info;
}

const OFF: Record<BackendFeature, { message: string; reason: string }> = {
  store: { message: "The store is not open yet.", reason: "store_disabled" },
  staffDocuments: { message: "Staff documents are not available yet.", reason: "staff_documents_disabled" },
};

/**
 * Throws the same error the server would send when the backend says this switch is
 * off. When the answer is unknown (older backend, no network) it returns and the
 * caller makes its request as before.
 */
export async function skipIfOff(feature: BackendFeature): Promise<void> {
  const info = await askBackend().catch(() => null);
  if (!backendFeatureOff(info, feature)) return;
  const { message, reason } = OFF[feature];
  throw Object.assign(new Error(message), { code: "functions/failed-precondition", details: { reason } });
}

/** For tests: forget the cached answer. */
export function resetBackendInfo(): void {
  cached = null;
}
