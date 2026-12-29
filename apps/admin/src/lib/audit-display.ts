import type { AuditLog } from "@autodeck/core";
export interface AuditTarget { label: string; href: string | null }
const verbs: Record<string, string> = { created: "created", submitted: "submitted", reviewed: "reviewed", updated: "updated", cancelled: "cancelled", confirmed: "confirmed", quoted: "prepared a quote for", quote_approved: "approved the quote for", status_advanced: "advanced the job for", final_checks_saved: "saved final checks for", photo_added: "added a photo to", past_service_created: "added a past service for", sealed: "completed quality checks for", recorded: "recorded a payment for", generated: "generated", paid: "marked paid", issued: "issued", archived: "archived", restored: "restored", deleted: "deleted", role_changed: "changed the role of", missed: "marked missed", purchased: "purchased", activated: "activated", expired: "marked expired", draft_sent: "sent the price for", draft_submitted: "wrote a price for", draft_returned: "sent back the price for", walkin_created: "checked in a", walkin_cancelled: "cancelled a", price_overridden: "changed the price of", service_changed: "changed the service on", bay_reassigned: "moved the bay for", arrival_saved: "saved the arrival check for", ready_photo_saved: "added the ready photo to", membership_covered: "used the Club plan for", noshow_resolved: "settled the missed", quote_declined: "said no to the quote for", reschedule_requested: "asked to move the", reschedule_decided: "answered the move of", cancel_requested: "asked to cancel the", cancel_resolved: "answered the cancel of", cancel_fee_settled: "settled the cancel fee for", cancel_charge_lowered: "lowered the cancel charge for", standby_arrived: "let in from standby the", advance_paid: "received an advance for", advance_initiated: "started an advance for", completed: "received", initiated: "started", failed: "could not take", refunded: "refunded", overpayment_flagged: "flagged an extra payment on", voided: "cancelled", month_downloaded: "downloaded a month of", config_updated: "changed the settings of", pin_set: "set a PIN for", pin_signed_in: "signed in", deactivated: "removed", counter_sale: "sold at the counter", order_placed: "placed", order_updated: "moved on", order_cancelled: "cancelled", product_saved: "saved", settings_saved: "changed the settings of", exchanged: "exchanged", job_linked: "linked to a visit", checked_in: "started the day for", checked_out: "ended the day for", message_sent: "wrote to", profile_updated: "updated", plan_created: "added", plan_updated: "changed", refresh_used: "used a free wash from", wash_restored: "gave back a wash to", coordination_requested: "asked for a call about", second_approval_required: "asked for a yes on", requested_by_office: "asked for", approved: "approved", rejected: "said no to", redeemed: "used", installed: "fitted", no_show: "marked as missed", renamed: "changed the name of", pay_changed: "changed the salary of", corrected: "corrected a day for", marked: "set a day for"  };
export function auditVerb(entry: AuditLog): string {
  if (entry.action === "paper.reviewed") return entry.after?.status === "REJECTED" ? "rejected" : entry.after?.status === "VERIFIED" ? "verified" : "sent for manual review";
  const part = entry.action.includes(".") ? entry.action.split(".").slice(1).join(" ") : entry.action.toLowerCase();
  if (entry.action === "testdata.removed") return "removed test entries";
  if (entry.action === "testdata.restored") return "brought back test entries";
  if (entry.action === "salary.paid") return "paid the salary of";
  if (entry.action === "salary.undone") return "undid the salary of";
  if (entry.action === "job.assigned") return entry.after?.name ? `gave ${String(entry.after.name)}` : "took back";
  if (entry.action === "attendance.overtime_asked") return "asked for extra time,";
  if (entry.action === "attendance.overtime_decided") return entry.after?.status === "approved" ? "added extra time for" : "said no to extra time for";
  if (entry.action === "staff.leave_asked") return "asked for time off,";
  if (entry.action === "staff.leave_decided") return entry.after?.status === "declined" ? "said no to time off for" : "gave time off to";
  if (entry.action === "attendance.auto_closed") return "closed the day for";
  return verbs[part] ?? part.replaceAll("_", " ");
}
/** What a record is called when it has no name of its own. */
const KINDS: Record<string, string> = { payment: "a payment", storeorder: "a store order", storesettings: "the store", membership: "a Club plan", gift: "a gift", refund: "a refund", approval: "a request", invoice: "a bill", booking: "a booking", job: "a visit", studio: "the studio", studioconfig: "the studio", story: "a story", offer: "an offer", expense: "money out", attendance: "a working day", quote: "a quote", pickup: "a pickup", review: "a review", vehicle: "a car", paper: "a paper", warranty: "a warranty", protection: "a protection record", inspection: "a check-up" };
export function auditTarget(entry: AuditLog, labels: Record<string, string> = {}): AuditTarget {
  const data = { ...(entry.before ?? {}), ...(entry.after ?? {}), ...(entry.metadata ?? {}) };
  const str = (key: string) => typeof data[key] === "string" ? String(data[key]) : "";
  const type = entry.entityType.toLowerCase().replaceAll("_", "");
  const label = labels[`${type}:${entry.entityId}`] || entry.targetLabel || str("registrationNumber") || str("invoiceNumber") || str("name") || str("reference") || (KINDS[type] ?? `${entry.entityType} ${entry.entityId.slice(0, 8)}`);
  const routes: Record<string, string> = { customer: "/customers/", booking: "/bookings/", invoice: "/invoices/", job: "/jobs/", servicejob: "/jobs/" };
  const href = routes[type] ? `${routes[type]}${encodeURIComponent(entry.entityId)}` : type === "vehicle" ? `/vehicles?search=${encodeURIComponent(label)}` : type === "paper" ? `/papers?paper=${encodeURIComponent(entry.entityId)}&status=${encodeURIComponent(String(entry.after?.status || "PENDING"))}` : type === "payment" ? `/payments?search=${encodeURIComponent(label)}` : null;
  return { label, href };
}
export function auditActor(entry: AuditLog, names: Record<string, string>): string {
  return names[entry.performedBy] || entry.performedByName || (entry.performedBy === "system" || entry.metadata?.automatic ? "AutoDeck" : `Account ${entry.performedBy.slice(0, 8)}`);
}
