"use client";

// What an automatic step could not finish: said in plain words, with a way to open it and a way to clear it.
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAdminAuth } from "../lib/auth-context";
import { formatDate } from "../lib/format";
import { clearStaffAlert, listenToStaffAlerts, type StaffAlert } from "../lib/staff-alerts-service";

export function useStaffAlerts(): StaffAlert[] {
  const { claims } = useAdminAuth();
  const [alerts, setAlerts] = useState<StaffAlert[]>([]);
  useEffect(() => {
    if (!claims) return undefined;
    return listenToStaffAlerts({ tenantId: claims.tenantId, studioId: claims.studioId, role: claims.role }, setAlerts, () => setAlerts([]));
  }, [claims]);
  return alerts;
}

const PEOPLE = ["customer_duplicate_contact", "customer_no_gmail", "account_deletion_failed"];
export type AlertPlace = "money" | "people";
/** Profile notices belong to Customers, the rest to Money. */
export const alertsFor = (alerts: readonly StaffAlert[], place: AlertPlace): StaffAlert[] => alerts.filter((a) => PEOPLE.includes(a.kind) === (place === "people"));

/** One kind, in plain words. Counts only: no customer details. */
const TEXT: Record<string, (n: number) => string> = {
  customer_duplicate_contact: (n) => (n === 1 ? "A customer may be saved twice, with the same contact." : `${n} customers may be saved twice, with the same contact.`),
  customer_no_gmail: (n) => (n === 1 ? "A customer has no Google sign-in." : `${n} customers have no Google sign-in.`),
  account_deletion_failed: (n) => `${n === 1 ? "An account" : `${n} accounts`} could not be deleted. It is tried again every night.`,
  shared_visit_cancel_capture_review: () => "A payment came in for a booking they wanted to cancel. Open it and cancel, or keep the booking.",
  unmatched_payment_capture: () => "Money came in that we could not match to a bill. Find it in Razorpay before you ask anyone to pay again.",
  membership_manual_review: () => "A Club payment is unclear. Check it in Razorpay before you send a new link.",
  gift_manual_review: () => "A gift payment is unclear. Check it in Razorpay before you send a new link.",
  waiting_cancel_link_terminal_processing: () => "They asked to cancel while a payment was still open. Open it and cancel the booking.",
  combined_cancel_payment_check: () => "They asked to cancel while a payment was still open. Open it and cancel the booking.",
  combined_cancel_capture_review: () => "A payment came in after they asked to cancel. Open it, cancel, then approve the refund.",
  waiting_cancel_review: () => "They asked to cancel and we still wait for the payment. Open it and cancel the booking.",
  waiting_cancel_refund_not_reserved: () => "A payment came in after they asked to cancel, and the refund did not start. Open it and give the money back.",
  ambiguous_payment_link: () => "An online payment fits more than one bill, so it was not counted. Check it in Razorpay.",
  late_membership_payment: () => "Money came in for a Club plan that had ended. A full refund was started.",
  late_membership_already_reserved: () => "Money came in for a Club plan that had ended. Its refund had already started.",
  refund_overdue: (n) => (n === 1 ? "A refund has not gone out for two working days. Open it and send it." : `${n} refunds have not gone out for two working days. Open them and send them.`),
  spare_product_sold: () => "A product left over from a cancelled order was used for another car. You can give that customer some of their 50% back.",
  refund_books_mismatch: () => "A refund at Razorpay does not match our record. Compare the two.",
  refund_event_pending: () => "Razorpay sent a refund update we could not match yet. Check it if this stays.",
  refund_pending_truncated: () => "Razorpay sent more refund updates than we could read at once. Check them if this stays.",
  refund_processed_unmatched: () => "Razorpay says a refund went through, but it does not match our record. Compare the two.",
  late_membership_refund_not_reserved: () => "Money came in for a Club plan that had ended, and the refund did not start. Give it back yourself.",
};

/** The booking a notice is about, when its own id says so. */
export const alertBooking = (a: StaffAlert): string | null => a.bookingId ?? (a.id.startsWith("waiting_cancel_") ? a.id.slice("waiting_cancel_".length) : null);

export function StaffAlertsNotice({ place }: { place: AlertPlace }) {
  const router = useRouter();
  const alerts = useStaffAlerts();
  const open = (a: StaffAlert) => { const id = alertBooking(a); router.push(a.jobId ? `/jobs/${encodeURIComponent(a.jobId)}` : id ? `/bookings/${encodeURIComponent(id)}` : `/payments?search=${encodeURIComponent(a.paymentId)}`); };
  return <StaffAlertsContent alerts={alertsFor(alerts, place)} capped={alerts.length >= 50} onOpen={open} onDone={clearStaffAlert} />;
}

export function StaffAlertsContent({ alerts, capped = false, onOpen, onDone }: { alerts: StaffAlert[]; capped?: boolean; onOpen: (a: StaffAlert) => void; onDone: (id: string) => Promise<unknown> }) {
  const [busy, setBusy] = useState("");
  const [problem, setProblem] = useState("");
  if (alerts.length === 0) return null;
  async function done(id: string) {
    if (busy) return;
    setBusy(id); setProblem("");
    try { await onDone(id); } catch { setProblem("That was not saved. Try again."); } finally { setBusy(""); }
  }
  const kinds = Array.from(new Set(alerts.map((a) => a.kind)));
  return (
    <section className="of-card of-checks" aria-label="Check these" data-testid="staff-alerts-notice">
      {kinds.map((k) => {
        const same = alerts.filter((a) => a.kind === k);
        return (
          <div key={k}>
            <p>{(TEXT[k] ?? (() => "Something could not finish by itself. Please check it."))(same.length)}</p>
            {same.map((a) => (
              <div key={a.id} className="of-strip">
                <small>{formatDate(a.createdAt)}</small>
                <span className="of-btns">
                  {a.jobId || alertBooking(a) || a.paymentId ? <button type="button" className="of-btn of-btn--small" onClick={() => onOpen(a)}>Open</button> : null}
                  <button type="button" className="of-btn of-btn--small" disabled={busy === a.id} onClick={() => void done(a.id)}>{busy === a.id ? "Saving" : "Done"}</button>
                </span>
              </div>
            ))}
          </div>
        );
      })}
      {capped ? <p className="of-soft">These are the 50 newest notices. Clear some to see older ones.</p> : null}
      {problem ? <p role="alert" className="of-error">{problem}</p> : null}
    </section>
  );
}
