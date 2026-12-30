import type { Firestore } from "firebase-admin/firestore";
import { HttpsError } from "firebase-functions/v2/https";
import { isClubSale, parseVisitInvoiceRead, type Invoice, type Service, type ServiceCategory, type ServiceJob } from "@autodeck/core";
import { COLLECTIONS } from "@autodeck/database";
import { istPeriod } from "./payment-money.js";

export type VisitBill = ReturnType<typeof parseVisitInvoiceRead>;
/** What a bill was for: a kind of service, goods from the store, a Club plan, or work we can no longer place. */
export type BillKind = ServiceCategory | "store" | "club";
const CAP = 1000;

/**
 * Every bill dated in one month (Asia/Kolkata), by the date on the bill, drafts left out. Read by date alone
 * (built-in index) and scoped here. Stops instead of returning part of a month.
 */
export async function readMonthBills(db: Firestore, tenantId: string, studioId: string, month: string): Promise<{ invoices: Invoice[]; visits: VisitBill[] }> {
  const { from, to } = istPeriod(month);
  const dated = (collection: string) => db.collection(collection).where("issuedAt", ">=", from).where("issuedAt", "<", to).limit(CAP + 1).get();
  const [single, shared] = await Promise.all([dated(COLLECTIONS.invoices()), dated(COLLECTIONS.visitInvoices())]);
  if (single.size > CAP || shared.size > CAP) throw new HttpsError("resource-exhausted", "Too many bills in this month for one download.");
  const mine = (d: { get: (field: string) => unknown }) => d.get("tenantId") === tenantId && d.get("studioId") === studioId;
  const invoices = single.docs.filter(mine).map((d) => d.data() as Invoice).filter((i) => i.status !== "draft");
  const visits = shared.docs.filter((d) => mine(d) && d.get("status") === "issued").map((d) => {
    try { return parseVisitInvoiceRead(d.data()); } catch { throw new HttpsError("failed-precondition", "One of this month's bills needs office review."); }
  });
  const byDate = (a: { issuedAt: string | null; invoiceNumber: string }, b: { issuedAt: string | null; invoiceNumber: string }) =>
    (a.issuedAt ?? "").localeCompare(b.issuedAt ?? "") || a.invoiceNumber.localeCompare(b.invoiceNumber);
  return { invoices: invoices.sort(byDate), visits: visits.sort(byDate) };
}

/** Splits a bill's final amount across its lines by their share, so the parts always add up to the bill. */
export function splitBill(totalPaise: number, lines: { kind: BillKind; paise: number }[]): Partial<Record<BillKind, number>> {
  const out: Partial<Record<BillKind, number>> = {};
  const sum = lines.reduce((n, l) => n + l.paise, 0);
  let left = totalPaise;
  lines.forEach((l, i) => {
    const share = i === lines.length - 1 ? left : sum > 0 ? Math.round((totalPaise * l.paise) / sum) : 0;
    left -= share;
    out[l.kind] = (out[l.kind] ?? 0) + share;
  });
  return out;
}

/** What the month's bills came to by kind of service, after discounts, without void bills and store refunds. */
export async function billedByKind(db: Firestore, bills: { invoices: Invoice[]; visits: VisitBill[] }): Promise<Partial<Record<BillKind, number>>> {
  const live = bills.invoices.filter((i) => i.status !== "void");
  const jobIds = [...new Set([...live.map((i) => i.jobId), ...bills.visits.flatMap((v) => v.components.map((c) => c.jobId))].filter((x): x is string => !!x))];
  const jobs = new Map((jobIds.length ? await db.getAll(...jobIds.map((id) => db.collection(COLLECTIONS.jobs()).doc(id))) : []).map((d) => [d.id, (d.data() as ServiceJob | undefined)?.serviceId]));
  const serviceIds = [...new Set([...jobs.values(), ...live.flatMap((i) => i.lineItems.map((l) => l.serviceId))].filter((x): x is string => !!x))];
  const services = new Map((serviceIds.length ? await db.getAll(...serviceIds.map((id) => db.collection(COLLECTIONS.services()).doc(id))) : []).map((d) => [d.id, (d.data() as Service | undefined)?.category]));
  const kindOf = (serviceId: string | null | undefined, jobId: string | null): BillKind => services.get(serviceId ?? "") ?? services.get(jobs.get(jobId ?? "") ?? "") ?? "other";
  const out: Partial<Record<BillKind, number>> = {};
  const add = (part: Partial<Record<BillKind, number>>) => { for (const [k, v] of Object.entries(part) as [BillKind, number][]) out[k] = (out[k] ?? 0) + v; };
  for (const i of live) {
    add(splitBill(i.total - (i.refundedPaise ?? 0), i.lineItems.map((l) => ({ kind: i.storeOrderId ? "store" as const : isClubSale(i) ? "club" as const : kindOf(l.serviceId, i.jobId), paise: l.total }))));
  }
  for (const v of bills.visits) for (const c of v.components) add({ [kindOf(null, c.jobId)]: c.amountPaise });
  return out;
}
