"use client";

import { collection, onSnapshot, query, where, type Unsubscribe } from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import type { Expense, ExpenseCategory, ExpensePaidVia } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { db, functions } from "./firebase";
import type { Spent } from "./office-money";

/** Live expense feed for one studio and month (YYYY-MM). */
export function listenToExpenses(
  tenantId: string,
  studioId: string,
  month: string,
  onData: (expenses: Expense[]) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  const q = query(
    collection(db, COLLECTIONS.expenses()),
    where("tenantId", "==", tenantId),
    where("studioId", "==", studioId),
    where("month", "==", month),
  );
  return onSnapshot(
    q,
    (snap) =>
      onData(snap.docs.map((d) => d.data() as Expense).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))),
    onError,
  );
}

export async function createExpense(studioId: string, s: Spent): Promise<void> {
  await httpsCallable(functions, "createExpense")({ studioId, amount: s.amountPaise, category: s.category, paidVia: s.paidVia, date: s.date, ...(s.vendor ? { vendor: s.vendor } : {}), ...(s.notes ? { notes: s.notes } : {}), ...(s.personId ? { employeeId: s.personId } : {}) });
}

export async function deleteExpense(expenseId: string): Promise<void> {
  const fn = httpsCallable<{ expenseId: string }, { id: string }>(functions, "deleteExpense");
  await fn({ expenseId });
}

/** Correct an entry (admin). Send only the fields that changed; null clears vendor or note. */
export async function updateExpense(input: {
  expenseId: string;
  amount?: number; // paise
  category?: ExpenseCategory;
  paidVia?: ExpensePaidVia;
  vendor?: string | null;
  date?: string;
  notes?: string | null;
}): Promise<void> {
  const fn = httpsCallable<typeof input, unknown>(functions, "updateExpense");
  await fn(input);
}
