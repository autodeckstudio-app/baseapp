// A whole month of bills for the accountant: one PDF with a bill on each page, or one spreadsheet.
import { httpsCallable } from "firebase/functions";
import { invoiceServiceLabel, type Invoice, type VisitInvoiceRead } from "@autodeck/core";
import { AUTODECK_ISSUER, buildInvoiceHtml, buildVisitInvoiceHtml, invoiceIsPaid, joinInvoicePages } from "@autodeck/ui/invoice";
import { functions } from "./firebase";
import { csvText } from "./csv";
import { methodLabel } from "./status-label";

export type MonthBill = { invoice: Invoice; customerName: string | null; vehicle: { make: string; model: string; registrationNumber: string } | null; method: string | null };
export type MonthBills = { month: string; bills: MonthBill[]; visitBills: VisitInvoiceRead[]; separateBills: number };

export async function getMonthBills(studioId: string, month: string): Promise<MonthBills> {
  return (await httpsCallable<{ studioId: string; month: string }, MonthBills>(functions, "getMonthBills", { timeout: 60_000 })({ studioId, month })).data;
}

const HEAD = ["Bill number", "Date", "Customer", "Car", "Number plate", "Work", "Subtotal", "Discount", "Tax", "Round off", "Total", "Given back", "State", "Paid by"];
const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }) : "");
const rupees = (paise: number) => paise / 100;

export function monthBillsCsv(m: MonthBills, catalogue: Record<string, string>): string {
  const single = m.bills.map(({ invoice: i, customerName, vehicle, method }) => [
    i.invoiceNumber, day(i.issuedAt), customerName ?? "", vehicle ? [vehicle.make, vehicle.model].filter(Boolean).join(" ") : "", vehicle?.registrationNumber ?? "",
    i.lineItems.map((l) => invoiceServiceLabel(l, catalogue)).join("; "),
    rupees(i.subtotal), rupees(i.discount), rupees(i.tax), rupees(i.roundOffPaise ?? 0), rupees(i.total), rupees(i.refundedPaise ?? 0),
    i.status === "void" ? "Void" : i.settlementKind === "membership_covered" ? "Club" : invoiceIsPaid(i) ? "Paid" : "Not paid", method ? methodLabel(method) : "",
  ]);
  const shared = m.visitBills.map((v) => [
    v.invoiceNumber, day(v.issuedAt), v.customerSnapshot.name, "", v.vehicleSnapshot.registrationNumber,
    v.components.flatMap((c) => c.lineItems.map((l) => l.description)).join("; "),
    rupees(v.subtotalPaise), rupees(v.discountPaise), rupees(v.taxPaise), rupees(v.roundOffPaise), rupees(v.totalPaise), 0, "Issued", "",
  ]);
  return csvText(HEAD, [...single, ...shared].sort((a, b) => String(a[1]).localeCompare(String(b[1])) || String(a[0]).localeCompare(String(b[0]))));
}

export function monthBillsHtml(m: MonthBills, catalogue: Record<string, string>): string {
  const pages = [
    ...m.bills.map((b) => ({ at: b.invoice.issuedAt ?? "", html: buildInvoiceHtml({ invoice: b.invoice, catalogue, studio: AUTODECK_ISSUER, customer: { name: b.customerName ?? "Counter sale" }, vehicle: b.vehicle }) })),
    ...m.visitBills.map((v) => ({ at: v.issuedAt, html: buildVisitInvoiceHtml(v) })),
  ].sort((a, b) => a.at.localeCompare(b.at));
  return joinInvoicePages(pages.map((p) => p.html), `AutoDeck bills ${m.month}`);
}
