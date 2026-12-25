"use client";

import { httpsCallable } from "firebase/functions";
import { functions } from "./firebase";
import type { Pick, Records, RemovalPlan } from "./customer-records";

export const getCustomerRecords = async (): Promise<Records> => (await httpsCallable<Record<string, never>, Records>(functions, "getCustomerRecords")({})).data;
/** Without a key it only says what would go. */
export const removeTestRecords = async (pick: Pick, key?: string): Promise<RemovalPlan> => (await httpsCallable<Pick & { key?: string }, RemovalPlan>(functions, "removeTestRecords", { timeout: 300_000 })({ ...pick, ...(key ? { key } : {}) })).data;
export const restoreTestRecords = async (removalId: string): Promise<number> => (await httpsCallable<{ removalId: string }, { restored: number }>(functions, "restoreTestRecords", { timeout: 300_000 })({ removalId })).data.restored;
