"use client";
// Launch plan Phase 2: one-time fill of the customer copies of bookings and payments for records
// written before the copy function was deployed. Owner (superadmin) only; the server checks the
// role again and audit-logs each page. Safe to run more than once.
import { useState } from "react";
import { httpsCallable } from "firebase/functions";
import { functions } from "../lib/firebase";
import { useAdminAuth } from "../lib/auth-context";

type Kind = "bookings" | "payments" | "approvals" | "papers";
const backfill = httpsCallable<{ kind: Kind; startAfter?: string }, { written: number; next: string | null }>(functions, "backfillCustomerCopies");

export async function fillAll(kind: Kind, call = backfill): Promise<number> {
  let total = 0;
  let startAfter: string | undefined;
  for (let page = 0; page < 1000; page++) {
    const r = (await call(startAfter ? { kind, startAfter } : { kind })).data;
    total += r.written;
    if (!r.next) return total;
    startAfter = r.next;
  }
  return total;
}

export function CustomerCopiesPanel() {
  const { user, claims } = useAdminAuth();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  if (!user || claims?.role !== "superadmin") return null;
  async function run() {
    if (busy) return;
    setBusy(true);
    setNote("Filling customer copies…");
    try {
      const bookings = await fillAll("bookings");
      const payments = await fillAll("payments");
      const approvals = await fillAll("approvals");
      const papers = await fillAll("papers");
      setNote(`Done. ${bookings} bookings, ${payments} payments, ${approvals} extra-work approvals and ${papers} car papers copied for customers.`);
    } catch {
      setNote("Couldn't finish. Nothing is lost; press the button again to continue.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="ax-panel" aria-labelledby="customer-copies-title">
      <h2 id="customer-copies-title" className="ax-title">Customer copies</h2>
      <p>Run once after deploying the new functions. Customers then see their older bookings, payments, extra-work approvals and car papers without any staff details.</p>
      <button type="button" className="ax-button" disabled={busy} onClick={() => void run()}>{busy ? "Working…" : "Fill customer copies"}</button>
      {note ? <p role="status">{note}</p> : null}
    </section>
  );
}
