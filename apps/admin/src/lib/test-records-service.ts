"use client";

import { httpsCallable } from "firebase/functions";
import { functions } from "./firebase";
import type { JoinPlan, Pick, Records, RemovalPlan } from "./customer-records";

export const getCustomerRecords = async (): Promise<Records> => (await httpsCallable<Record<string, never>, Records>(functions, "getCustomerRecords")({})).data;
/** Without a key it only says what would go. */
export const removeTestRecords = async (pick: Pick, key?: string): Promise<RemovalPlan> => (await httpsCallable<Pick & { key?: string }, RemovalPlan>(functions, "removeTestRecords", { timeout: 300_000 })({ ...pick, ...(key ? { key } : {}) })).data;
export const restoreTestRecords = async (removalId: string): Promise<number> => (await httpsCallable<{ removalId: string }, { restored: number }>(functions, "restoreTestRecords", { timeout: 300_000 })({ removalId })).data.restored;

/** Two records of one person. Without a key it only says what would move. */
export const joinCustomers = async (a: string, b: string, key?: string): Promise<JoinPlan> => (await httpsCallable<{ customerIds: string[]; key?: string }, JoinPlan>(functions, "joinCustomers", { timeout: 120_000 })({ customerIds: [a, b], ...(key ? { key } : {}) })).data;
export const keepCustomersApart = async (which: { customerIds: string[] } | { joinId: string }): Promise<void> => { await httpsCallable(functions, "keepCustomersApart", { timeout: 120_000 })(which); };
