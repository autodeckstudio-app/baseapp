// Money, today: what came in, what is still owed, what went out and what was given back, as one list.
// Pure; the page feeds it live records.
import { daysSince, spentAs, vehicleSnapshotLabel, type Expense, type ExpenseCategory, type ExpensePaidVia, type Payment, type ServiceJob, type SpentAs, type ToCollectEntry, type VehicleSnapshot } from "@autodeck/core";
import { workName } from "./office-board";
import { formatDate, formatPaise, formatTime, studioToday } from "./format";
import { methodLabel } from "./status-label";

/** Kept on a booking that Office cancelled because the customer asked, so the page can say so. */
export const CUSTOMER_ASKED = "Customer asked to cancel";

export type MoneyFilter = "all" | "collect" | "check" | "out" | "refunds";
export const MONEY_FILTERS: readonly (readonly [MoneyFilter, string])[] = [["all", "All"], ["collect", "To collect"], ["check", "To check"], ["out", "Money out"], ["refunds", "Refunds"]];
export type MoneyRow = { key: string; open: { kind: "due" | "paid" | "out"; id: string }; title: string; sub: string; end: string; tone: "plain" | "late" | "act" };
export type BillFacts = { no: string; car: string };
export type MoneyInput = {
  payments: Payment[]; expenses: Expense[]; due: ToCollectEntry<ServiceJob>[]; today: string; now: number;
  names: Record<string, string>; bills: Record<string, BillFacts>; cars: Record<string, VehicleSnapshot | null>;
};

export const SPENT_ON: Record<SpentAs, string> = { SUPPLIES: "Materials", EQUIPMENT: "Equipment", RENT: "Rent", UTILITIES: "Power and water", SALARY: "Salary", SALARY_ADVANCE: "Salary advance", MAINTENANCE: "Repairs", MARKETING: "Marketing", OTHER: "Other" };
export const SPENT_WITH: Record<ExpensePaidVia, string> = { CASH: "Cash", UPI: "UPI", CARD: "Card", BANK_TRANSFER: "Bank", OTHER: "Other" };

export const isWaiting = (p: Payment): boolean => p.status === "pending" || p.status === "processing";
/** Only a UPI payment the customer says they made needs the owner to look in the account. */
export const needsConfirm = (p: Payment): boolean => isWaiting(p) && p.method === "upi_manual";
/** An online payment nobody finished. It clears by itself after a day (lib/unfinished-payment.ts on the server); one that is still here then needs a tap. */
export const neverFinished = (p: Payment, now: number): boolean => isWaiting(p) && !needsConfirm(p) && now - Date.parse(p.createdAt) >= 24 * 3600_000;
/** Online payments that did not go through in the last 2 days and were not paid another way since. Older ones need nothing. */
export const failedRows = (payments: Payment[], now: number): Payment[] => {
  const same = (a: Payment, b: Payment) => (["jobId", "bookingId", "membershipId", "giftId", "storeOrderId"] as const).some((k) => !!a[k] && a[k] === b[k]);
  return payments.filter((p) => p.status === "failed" && now - Date.parse(p.createdAt) < 48 * 3600_000 && !payments.some((x) => x.status === "completed" && x.createdAt >= p.createdAt && same(p, x)));
};
export const failedLately = (payments: Payment[], now: number): number => failedRows(payments, now).length;
export const wasReturned = (p: Payment): boolean => p.status === "refunded" || p.status === "partially_refunded" || !!p.externalReturnRecordId;

/** "Went home today", "Waiting 3 days". */
export const waitingWords = (since: string | null, now: number): string => {
  if (!since) return "";
  const d = daysSince(since, now);
  return d === 0 ? "Went home today" : `Waiting ${d} ${d === 1 ? "day" : "days"}`;
};
export const collectMessage = (name: string, duePaise: number, car: string): string =>
  `Hi ${name.trim().split(/\s+/)[0] || "there"}, ${formatPaise(duePaise)} is still to be paid for your ${car || "car"} at AutoDeck. Please pay when you can. Thank you.`;

export const carOfJob = (j: ServiceJob, cars: Record<string, VehicleSnapshot | null>): string => vehicleSnapshotLabel(j.vehicleSnapshot ?? cars[j.vehicleId] ?? null) || "";
export const payerName = (p: Payment, names: Record<string, string>): string => (p.customerId ? names[p.customerId] ?? "Customer" : "At the counter");
/** What the payment was for, when no car is on its bill. */
export const paidFor = (p: Payment): string => (p.storeOrderId ? "Store" : p.membershipId ? "Club" : p.giftId ? "Gift" : p.bookingId && !p.jobId ? "Booking" : "Visit");
/** "10:40 am" today, "20 Dec 2026" before. */
const when = (iso: string, today: string): string => (studioToday(new Date(iso)) === today ? formatTime(iso) : formatDate(iso));

export function paymentRow(p: Payment, i: Pick<MoneyInput, "today" | "names" | "bills">): MoneyRow {
  const car = p.invoiceId ? i.bills[p.invoiceId]?.car ?? "" : "";
  const back = wasReturned(p);
  const by = `${methodLabel(p.method)}, ${when(back && p.refundedAt ? p.refundedAt : p.createdAt, i.today)}`;
  const row = { key: `p:${p.id}`, open: { kind: "paid" as const, id: p.id }, title: [car, payerName(p, i.names)].filter(Boolean).join(", ") };
  if (needsConfirm(p)) return { ...row, sub: `${formatPaise(p.amount)}, ${by}`, end: "Confirm", tone: "act" };
  if (isWaiting(p)) return { ...row, sub: `Never finished, ${by}`, end: formatPaise(p.amount), tone: "plain" };
  if (p.status === "failed") return { ...row, sub: `Did not go through, ${by}`, end: formatPaise(p.amount), tone: "late" };
  if (p.status === "cancelled") return { ...row, sub: `Cancelled, ${by}`, end: formatPaise(p.amount), tone: "plain" };
  if (p.externalReturnRecordId) return { ...row, sub: `Given back outside the app, ${by}`, end: formatPaise(p.amount), tone: "plain" };
  if (back) return { ...row, sub: `${p.status === "refunded" ? "Given back" : "Part given back"}, ${by}`, end: `- ${formatPaise(p.refundAmount ?? p.amount)}`, tone: "plain" };
  return { ...row, sub: car ? by : `${paidFor(p)}, ${by}`, end: formatPaise(p.amount), tone: "plain" };
}
export function expenseRow(e: Expense): MoneyRow {
  return { key: `e:${e.id}`, open: { kind: "out", id: e.id }, title: e.vendor || e.notes || SPENT_ON[spentAs(e)], sub: `${SPENT_ON[spentAs(e)]}, ${SPENT_WITH[e.paidVia].toLowerCase() === "upi" ? "UPI" : SPENT_WITH[e.paidVia].toLowerCase()}, ${formatDate(e.date)}`, end: `- ${formatPaise(e.amount)}`, tone: "plain" };
}
function dueRow(e: ToCollectEntry<ServiceJob>, i: MoneyInput): MoneyRow {
  return { key: `d:${e.key}`, open: { kind: "due", id: e.key }, title: [carOfJob(e.job, i.cars), i.names[e.job.customerId] ?? ""].filter(Boolean).join(", ") || "Customer", sub: [e.jobs.map(workName).filter(Boolean).join(", "), waitingWords(e.since, i.now)].filter(Boolean).join(". "), end: `${formatPaise(e.duePaise)} due`, tone: "late" };
}

const isOn = (iso: string | null | undefined, day: string): boolean => !!iso && studioToday(new Date(iso)) === day;
/** All shows today, plus everything still owed or waiting for a yes, however old. A search looks through every payment loaded. */
export function moneyRows(i: MoneyInput, filter: MoneyFilter, search = ""): MoneyRow[] {
  const q = search.trim().toLowerCase();
  const due = i.due.map((e) => dueRow(e, i));
  const pay = (keep: (p: Payment) => boolean) => i.payments.filter(keep).map((p) => paymentRow(p, i));
  const out = (keep: (e: Expense) => boolean) => i.expenses.filter(keep).map(expenseRow);
  if (q) {
    const hit = (r: MoneyRow, more = "") => `${r.title} ${r.sub} ${more}`.toLowerCase().includes(q);
    return [
      ...due.filter((r) => hit(r)),
      ...i.payments.map((p) => ({ p, r: paymentRow(p, i) })).filter(({ p, r }) => hit(r, [p.id, p.customerId, p.jobId, p.bookingId, p.manualReference, p.invoiceId ? i.bills[p.invoiceId]?.no : ""].filter(Boolean).join(" "))).map(({ r }) => r),
      ...out(() => true).filter((r) => hit(r)),
    ];
  }
  if (filter === "collect") return due;
  const failed = new Set(filter === "check" ? failedRows(i.payments, i.now) : []);
  if (filter === "check") return pay((p) => needsConfirm(p) || neverFinished(p, i.now) || failed.has(p)).sort((a, b) => Number(b.tone === "act") - Number(a.tone === "act"));
  if (filter === "out") return out(() => true);
  if (filter === "refunds") return pay(wasReturned);
  return [
    ...pay(needsConfirm), ...due,
    ...pay((p) => !needsConfirm(p) && (isOn(p.createdAt, i.today) || isOn(p.refundedAt, i.today))),
    ...out((e) => e.date === i.today),
  ];
}

/** The same sum Today shows: payments completed today, in studio time. */
export const takenOn = (payments: Payment[], day: string): number => payments.filter((p) => p.status === "completed" && isOn(p.createdAt, day)).reduce((s, p) => s + p.amount, 0);
export const spentOn = (expenses: Expense[], day: string): number => expenses.filter((e) => e.date === day).reduce((s, e) => s + e.amount, 0);

/** Money out as typed. `personId` is whose salary advance it is. */
export type Spent = { amountPaise: number; category: ExpenseCategory; paidVia: ExpensePaidVia; vendor: string; date: string; notes: string; personId?: string };
/** What can be picked by hand. A salary is only written when it is paid on the person's page, and an advance is always someone's. */
export function spendKinds(entry: Expense | null): ExpenseCategory[] {
  return (Object.keys(SPENT_ON) as SpentAs[]).filter((k): k is ExpenseCategory => k !== "SALARY" && (k !== "SALARY_ADVANCE" || !entry || entry.category === k));
}
export type ExpensePatch = { amount?: number; category?: ExpenseCategory; paidVia?: ExpensePaidVia; vendor?: string | null; date?: string; notes?: string | null };
/** The fields that differ from the saved entry; an empty object means nothing to save. */
export function expensePatch(before: Expense, after: Spent): ExpensePatch {
  const patch: ExpensePatch = {};
  if (after.amountPaise !== before.amount) patch.amount = after.amountPaise;
  if (after.category !== before.category) patch.category = after.category;
  if (after.paidVia !== before.paidVia) patch.paidVia = after.paidVia;
  if (after.date !== before.date) patch.date = after.date;
  if (after.vendor !== (before.vendor ?? "")) patch.vendor = after.vendor || null;
  if (after.notes !== (before.notes ?? "")) patch.notes = after.notes || null;
  return patch;
}

/** What customers paid ahead for products that are not fitted yet. */
export type HeldForOrders = { orders: number; paise: number };
export const heldForOrders = (orders: readonly { paidPaise: number }[]): HeldForOrders => ({ orders: orders.filter((o) => o.paidPaise > 0).length, paise: orders.reduce((s, o) => s + Math.max(0, o.paidPaise), 0) });
