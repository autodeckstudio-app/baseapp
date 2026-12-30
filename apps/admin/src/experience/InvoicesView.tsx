"use client";

// Money, bills: every bill, newest first. Presentational; the page owns the data.
import { useState } from "react";
import type { Invoice, InvoiceStatus } from "@autodeck/core";
import { isClubSale, vehicleSnapshotLabel } from "@autodeck/core";
import { invoiceIsPaid } from "@autodeck/ui/invoice";
import { readableErrorMessage } from "@autodeck/ui/readable-error";
import { formatDate, formatPaise } from "../lib/format";
import { methodLabel } from "../lib/status-label";
import { Chips } from "./floor-view";
import { Note, Row, Rows } from "./office-kit";
import { MoneySwitch } from "./MoneyView";

const PAGE = 40;
type Names = Record<string, string>;
type BillFilter = InvoiceStatus | "" | "club";
const INVOICE_FILTERS: readonly (readonly [BillFilter, string])[] = [
  ["", "All"],
  ["paid", "Paid"],
  ["issued", "Not paid"],
  ["club", "Club"],
  ["void", "Cancelled"],
];
type BillRow = Pick<Invoice, "id" | "invoiceNumber" | "customerId" | "status" | "total" | "issuedAt"> & {
  customerName?: string;
  customerSnapshot?: Invoice["customerSnapshot"];
  shared?: boolean;
  paymentId?: string | null;
  leftToPayPaise?: number;
  storeOrderId?: string | null;
  settlementKind?: Invoice["settlementKind"];
  membershipId?: string;
  vehicleSnapshot?: Invoice["vehicleSnapshot"];
  lineItems?: Pick<Invoice["lineItems"][number], "description">[];
};
const isClubBill = (i: BillRow) => i.settlementKind === "membership_covered";
/** What the bill itself says: the stored status stays "issued" after the money is taken. A shared visit's bill is made only when it is all paid. */
export const billState = (i: BillRow): InvoiceStatus =>
  invoiceIsPaid({ status: i.status, paymentId: i.paymentId ?? null, ...(i.storeOrderId ? { storeOrderId: i.storeOrderId } : {}) }) || (i.shared && i.status === "issued") ? "paid" : i.status;
/** The word beside a bill: Paid, Not paid, or how much is left after a part payment. */
export const billWord = (i: BillRow): string => {
  const state = billState(i);
  return state === "issued" ? (i.leftToPayPaise !== undefined && i.leftToPayPaise < i.total ? `${formatPaise(i.leftToPayPaise)} left to pay` : "Not paid") : state === "void" ? "Cancelled" : state === "paid" ? "Paid" : "Draft";
};
/** "Detail, glass coating" or "Detail +2". */
export function billWork(lines: { description: string }[] | undefined): string {
  const names = (lines ?? []).map((l) => l.description.trim()).filter(Boolean);
  if (names.length === 0) return "";
  if (names.length <= 2) return names.join(", ");
  return `${names[0]} +${names.length - 1}`;
}

export function InvoicesView(p: {
  invoices: BillRow[];
  names: Names;
  /** Payment method by payment id ("upi", "cash"...), for the Paid by column. */
  methods?: Names;
  loading: boolean;
  error: string | null;
  status: BillFilter;
  onStatus: (s: BillFilter) => void;
  search: string;
  onSearch: (q: string) => void;
  onOpen: (id: string,shared?:boolean) => void;
}) {
  const [limit, setLimit] = useState(PAGE);
  const q = p.search.trim().toLowerCase();
  const billTo = (i: BillRow) => i.customerName ?? i.customerSnapshot?.name ?? (i.customerId ? p.names[i.customerId] ?? "Customer" : "Counter sale");
  const car = (i: BillRow) => { const v = i.vehicleSnapshot; return v ? (v.model || vehicleSnapshotLabel(v) || v.registrationNumber || "") : ""; };
  const rows = p.invoices.filter((inv) => {
    if (p.status === "club" ? !isClubBill(inv) && !isClubSale(inv) : p.status && billState(inv) !== p.status) return false;
    if (!q) return true;
    return [inv.invoiceNumber, inv.id, billTo(inv), inv.vehicleSnapshot?.registrationNumber, car(inv)].filter(Boolean).join(" ").toLowerCase().includes(q);
  });
  const paidBy = (i: BillRow) => {
    if (isClubBill(i)) return "Club";
    const m = i.paymentId ? p.methods?.[i.paymentId] : undefined;
    return m && m !== i.paymentId ? methodLabel(m) : "";
  };
  const amount = (i: BillRow) => (i.status === "void" ? "Cancelled" : isClubBill(i) && i.total === 0 ? "Club" : formatPaise(i.total));
  return (
    <div className="of-page">
      <h1 className="of-only-read">Bills</h1>
      <div className="of-tools-row"><MoneySwitch at="bills" /></div>
      <div className="of-tools-row">
        <Chips label="Show" value={p.status} options={INVOICE_FILTERS} onPick={(s) => { p.onStatus(s); setLimit(PAGE); }} />
        <input className="of-field" type="search" aria-label="Find a bill by number, customer or car" placeholder="Bill, customer or car" value={p.search} onChange={(e) => { p.onSearch(e.target.value); setLimit(PAGE); }} />
      </div>
      {p.error ? <Note title="Bills could not load">{readableErrorMessage(p.error, "Check your internet and refresh.") ?? p.error}</Note>
        : p.loading ? <p role="status" className="of-soft">Loading bills</p>
        : rows.length ? (
          <>
            <Rows>
              {rows.slice(0, limit).map((i) => (
                <button key={i.id} type="button" className="of-row of-person" onClick={() => p.onOpen(i.id, i.shared)}>
                  <b>{billTo(i)}</b><span>{billState(i) === "paid" ? ["Paid", paidBy(i)].filter(Boolean).join(", ") : billState(i) === "issued" ? billWord(i) : ""}</span>
                  <span>{[i.invoiceNumber || "Draft", i.issuedAt ? formatDate(i.issuedAt) : "Not issued"].join(", ")}</span><span>{[car(i), billWork(i.lineItems)].filter(Boolean).join(", ")}</span><em data-tone="plain">{amount(i)}{billState(i) === "issued" ? <small>{billWord(i)}</small> : null}</em>
                </button>
              ))}
            </Rows>
            {rows.length > limit ? <button type="button" className="of-more" onClick={() => setLimit((n) => n + PAGE)}>{`Show ${Math.min(rows.length - limit, PAGE)} more`}</button> : null}
          </>
        ) : <Note title={p.invoices.length ? "Nothing found" : "No bills yet"}>{p.invoices.length ? "Try fewer letters or another filter." : "A bill is made when a car or a Club plan is paid for, or when a car goes home to pay later."}</Note>}
      <Rows><Row href="/invoices/past" title="A visit from before the app" sub="Add its bill to the customer's history" end="Add" /></Rows>
    </div>
  );
}
