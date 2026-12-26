"use client";

// Ready words for customers without the app. Asking again with `sent` clears one and returns what is left.
import { httpsCallable } from "firebase/functions";
import { functions } from "./firebase";

/** Mirrors CustomerWords in functions/src/functions/customer/customerWords.ts. */
export type CustomerWords = { id: string; customerId: string; name: string; phone: string; title: string; body: string; entityType: string | null; entityId: string | null; createdAt: string };
export const customerWords = async (sent?: string): Promise<CustomerWords[]> => (await httpsCallable<{ sent?: string }, { words: CustomerWords[] }>(functions, "customerWords")(sent ? { sent } : {})).data.words;
