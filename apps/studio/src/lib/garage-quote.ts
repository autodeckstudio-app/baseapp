import { doc, onSnapshot } from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import { COLLECTIONS } from "@autodeck/database";
import type { QuoteDraft, QuoteDraftLine } from "@autodeck/core";
import { db, functions } from "./firebase";

/** Live staff-only draft for a price-on-request booking (doc id == bookingId). Null when none exists yet. */
export function listenToQuoteDraft(bookingId: string, next: (draft: QuoteDraft | null) => void, fail: (e: Error) => void): () => void {
  return onSnapshot(doc(db, COLLECTIONS.quoteDrafts(), bookingId), (snap) => next(snap.exists() ? (snap.data() as QuoteDraft) : null), fail);
}

/** Staff send the quotation to the office. The server checks every line and the revision. */
export async function submitQuoteDraft(input: { bookingId: string; expectedRevision: number; lines: QuoteDraftLine[]; findings: string }): Promise<{ revision: number }> {
  const fn = httpsCallable<typeof input, { revision: number }>(functions, "submitQuoteDraft");
  return (await fn(input)).data;
}
