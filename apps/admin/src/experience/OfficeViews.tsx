"use client";

// Presentational office lists. Pages own data and actions; these own the
// look, so the /design previews render exactly what staff see.
import { readableErrorMessage } from "@autodeck/ui/readable-error";
import { customerMatches, plateIndex } from "../lib/customer-search";
import Link from "next/link";
import { auditActor, auditTarget, auditVerb } from "../lib/audit-display";
import{JobSummaryIcon}from"../components/JobSummaryIcon";
import { useState, type FormEvent, type ReactNode } from "react";
import type { AuditLog, Customer, Invoice, InvoiceStatus, Payment, PaymentStatus, ServiceJob } from "@autodeck/core";
import { PageHead, Toolbar, Segmented, ListPane, Drawer, type Column } from "./Office";
import { StatusBadge } from "../components/StatusBadge";
import { formatPaise, formatDate, formatDateTime, studioToday } from "../lib/format";
import { invoiceIsPaid } from "@autodeck/ui/invoice";
import { methodLabel, statusLabel } from "../lib/status-label";
import type { RefundWork } from "../lib/refund-work-service";
import { isToCollect, jobDuePaise, refundStartOverdue, vehicleSnapshotLabel } from "@autodeck/core";
/** Office screens show a plain sentence, never a backend code such as "internal". */
const officeError = (e: string) => readableErrorMessage(e, "These records could not load. Check your connection and retry.") ?? e;

type Names = Record<string, string>;
/** "16 Dec, 4:42 pm" in studio time: short enough for one line on a phone. */
const shortWhen = (iso: string | null) => (iso ? new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }) : "-");

/* ---------------- Customers ---------------- */

const CLUB_LABEL: Record<string, string> = { starter: "Starter", silver: "Silver", gold: "Gold", platinum: "Platinum" };
/** "Today", "Yesterday", or "14 Dec" (with the year when it is not this year). */
export function lastVisitLabel(iso: string, now: Date = new Date()): string {
  const day = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const a = day(new Date(iso));
  const t = day(now);
  if (a === t) return "Today";
  if (a === day(new Date(now.getTime() - 86400000))) return "Yesterday";
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", ...(a.slice(0, 4) !== t.slice(0, 4) ? { year: "numeric" } : {}), timeZone: "Asia/Kolkata" });
}

export function CustomersView(p: {
  customers: Customer[];
  loading: boolean;
  error: string | null;
  search: string;
  onSearch: (q: string) => void;
  vehicles?: { ownerId: string; registrationNumber?: string; model?: string }[];
  jobs?: Pick<ServiceJob, "customerId" | "createdAt" | "status" | "paymentStatus" | "totalAmount" | "combinedSettlement" | "offlineSettlement">[] | undefined;
  /** Active Club memberships, for the Club column. */
  memberships?: { customerId: string; tier: string; status: string }[] | undefined;
  onPlateLookup: (plate: string) => void;
  plateMessage: string | null;
  onOpen: (id: string) => void;
}) {
  const q = p.search.trim().toLowerCase();
  const plates = plateIndex(p.vehicles ?? []);
  const rows = q ? p.customers.filter((c) => customerMatches(c, p.search, plates)) : p.customers;
  // Per-customer facts staff actually need: cars, last visit, money to collect.
  const stats = new Map<string, { visits: number; last: string; due: number; partial: boolean }>();
  for (const j of p.jobs ?? []) {
    if (j.status === "CANCELLED") continue;
    const st = stats.get(j.customerId) ?? { visits: 0, last: "", due: 0, partial: false };
    st.visits += 1;
    if (j.createdAt > st.last) st.last = j.createdAt;
    if (isToCollect(j)) st.due += jobDuePaise(j);
    if (j.status === "DELIVERED" && j.paymentStatus === "partial") st.partial = true;
    stats.set(j.customerId, st);
  }
  const carsOf = new Map<string, { plate: string; model: string }[]>();
  for (const v of p.vehicles ?? []) {
    if (!v.registrationNumber && !v.model) continue;
    carsOf.set(v.ownerId, [...(carsOf.get(v.ownerId) ?? []), { plate: v.registrationNumber ?? "", model: v.model?.trim() ?? "" }]);
  }
  const clubOf = new Map<string, string>();
  for (const m of p.memberships ?? []) if (m.status === "active") clubOf.set(m.customerId, CLUB_LABEL[m.tier] ?? m.tier);
  const haveJobs = p.jobs !== undefined;
  const haveClub = p.memberships !== undefined;
  const cols: Column<Customer>[] = [
    { key: "name", head: "Name", kind: "strong", width: "minmax(0, 1.6fr)", cell: (c) => (
      <span className="ax-cust-cell">
        <span className="ax-cust-name">{c.name || "Unnamed customer"}{c.authUid ? null : <span className="ax-cust-tag">Not on app</span>}</span>
        {c.phone ? <span className="ax-cust-sub">{c.phone}</span> : null}
      </span>
    ) },
    { key: "cars", head: "Cars", kind: "data", width: "minmax(0, 1.8fr)", cell: (c) => {
      const cars = carsOf.get(c.id) ?? [];
      if (cars.length === 0) return null;
      const names = cars.map((x) => x.model).filter(Boolean);
      return (
        <span className="ax-cust-cell">
          {names.length ? <span className="ax-cust-models">{names.slice(0, 2).join(", ")}{names.length > 2 ? ` +${names.length - 2}` : ""}</span> : null}
          <span className="ax-cust-cars">{cars.filter((x) => x.plate).slice(0, 2).map((x) => <span key={x.plate} className="ax-plate-chip">{x.plate}</span>)}</span>
        </span>
      );
    } },
    ...(haveClub ? [{ key: "club", head: "Club", kind: "muted" as const, width: "minmax(0, .7fr)", cell: (c: Customer) => clubOf.get(c.id) ?? "" }] : []),
    ...(haveJobs ? [
      { key: "last", head: "Last visit", kind: "muted" as const, width: "minmax(0, .8fr)", cell: (c: Customer) => { const l = stats.get(c.id)?.last; return l ? lastVisitLabel(l) : "Never"; } },
      { key: "due", head: "To collect", kind: "data" as const, width: "minmax(0, .8fr)", align: "end" as const, cell: (c: Customer) => {
        const st = stats.get(c.id);
        if (st && st.due > 0) return <span className="ax-due">{formatPaise(st.due)}</span>;
        return st?.partial ? <span className="ax-cust-sub">Part paid</span> : null;
      } },
    ] : []),
  ];
  const head = <PageHead eyebrow="People" title="Customers" />;
  if (p.error) return <div className="ax-page">{head}<div className="ax-panel ax-empty" role="alert"><p className="ax-title">Records unavailable</p><p>{officeError(p.error)}</p><button type="button" className="ax-button" onClick={() => window.location.reload()}>Retry</button></div></div>;
  if (p.loading) return <div className="ax-page">{head}<div className="ax-panel" role="status">Loading records...</div></div>;
  // One box: it filters the loaded list as you type. Enter with no match looks the plate up across all records.
  const submit = (e: FormEvent) => { e.preventDefault(); if (q && rows.length === 0) p.onPlateLookup(p.search.trim().toUpperCase()); };
  return (
    <div className="ax-page">
      {head}
      <Toolbar count={{ shown: rows.length, total: p.customers.length }}>
        <form className="ax-inline-form ax-cust-search" onSubmit={submit} role="search">
          <input className="ax-search" type="search" aria-label="Search customers by name, phone or number plate" placeholder="Name, phone or number plate" value={p.search} onChange={(e) => p.onSearch(e.target.value)} />
        </form>
      </Toolbar>
      {q && rows.length === 0 && !p.plateMessage ? <p className="ax-note">No one on this list. Press Enter to look the plate up in all records.</p> : null}
      {p.plateMessage && <p className="ax-status-msg ax-status-msg--warn">{p.plateMessage}</p>}
      <ListPane
        rows={rows}
        columns={cols}
        listClassName="ax-list--cards"
        loading={p.loading}
        error={p.error}
        onOpen={(c) => p.onOpen(c.id)}
        empty={q ? { title: "No one matches that", body: "Try part of the name, the phone number or the number plate." } : { title: "No customers yet", body: "Customers appear here after their first booking or sign-in." }}
      />
    </div>
  );
}

/* ---------------- Payments ---------------- */

const PAYMENT_FILTERS: { value: PaymentStatus | ""; label: string }[] = [
  { value: "", label: "All" },
  { value: "pending", label: "To confirm" },
  { value: "failed", label: "Failed" },
  { value: "refunded", label: "Refunded" },
];

export function PaymentsView(p: {
  payments: Payment[];
  names: Names;
  invoiceNos?: Names;
  loading: boolean;
  error: string | null;
  status: PaymentStatus | "";
  onStatus: (s: PaymentStatus | "") => void;
  search: string;
  onSearch: (q: string) => void;
  message: string | null;
  refundingId: string | null;
  onRefund: (id: string, reason: string) => void;
  confirmingId: string | null;
  onConfirmReceived: (payment: Payment) => void;
  onOpenInvoice: (id: string) => void;
  today: string;
  /** Shown right under the title, e.g. refund work that needs attention. */
  attention?: ReactNode;
  /** Shown under the list, e.g. how many records are loaded. */
  footer?: ReactNode;
}) {
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [ackId, setAckId] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const q = p.search.trim().toLowerCase();
  const buyer = (x: Payment) => (x.customerId ? p.names[x.customerId] ?? "Customer" : "Counter sale");
  const rows = p.payments.filter((x) => {
    if (p.status === "pending" ? !(x.status === "pending" || x.status === "processing") : p.status && x.status !== p.status) return false;
    if (!q) return true;
    return [x.id, x.customerId, x.jobId, x.bookingId, buyer(x), x.invoiceId ? p.invoiceNos?.[x.invoiceId] : ""].filter(Boolean).join(" ").toLowerCase().includes(q);
  });
  const done = p.payments.filter((x) => x.status === "completed");
  const takenToday = done.filter((x) => studioToday(new Date(x.createdAt)) === p.today).reduce((s, x) => s + x.amount, 0);
  const waiting = p.payments.filter((x) => x.status === "pending" || x.status === "processing").length;
  const failed = p.payments.filter((x) => x.status === "failed").length;

  // A row is one line of facts; every action lives in the panel that opens when the row is tapped.
  const cols: Column<Payment>[] = [
    { key: "who", head: "Customer", kind: "strong", width: "minmax(96px, 1.6fr)", cell: buyer },
    { key: "when", head: "When", kind: "muted", width: "minmax(120px, 1fr)", cell: (x) => `${shortWhen(x.createdAt)} · ${methodLabel(x.method)}` },
    { key: "status", head: "Status", width: "112px", cell: (x) => x.externalReturnRecordId ? <StatusBadge label="Returned outside" tone="neutral" /> : (x.status === "pending" || x.status === "processing" ? <StatusBadge label="To confirm" tone="warning" /> : <StatusBadge label={x.status} />) },
    { key: "amt", head: "Amount", kind: "data", align: "end", width: "96px", cell: (x) => formatPaise(x.amount) },
  ];
  const open = p.payments.find((x) => x.id === openId) ?? null;
  if (p.error) return <div className="ax-page"><PageHead eyebrow="Money" title="Payments" />{p.attention}<div className="ax-panel ax-empty" role="alert"><p className="ax-title">Records unavailable</p><p>{officeError(p.error)}</p><button type="button" className="ax-button" onClick={() => window.location.reload()}>Retry</button></div></div>;
  if (p.loading) return <div className="ax-page"><PageHead eyebrow="Money" title="Payments" />{p.attention}<div className="ax-panel" role="status">Loading records...</div></div>;
  return (
    <div className="ax-page">
      <PageHead
        eyebrow="Money"
        title="Payments"
        kpis={[
          { value: formatPaise(takenToday), label: "Taken today", tone: "premium" },
          { value: waiting, label: "To confirm", tone: waiting ? "accent" : undefined },
          ...(failed ? [{ value: failed, label: "Failed", tone: "danger" as const }] : []),
        ]}
      />
      {p.attention}
      <Toolbar count={{ shown: rows.length, total: p.payments.length }}>
        <Segmented value={p.status} options={PAYMENT_FILTERS} onChange={p.onStatus} />
        <input className="ax-search" type="search" aria-label="Search payments" placeholder="Name, job or booking" value={p.search} onChange={(e) => p.onSearch(e.target.value)} />
      </Toolbar>
      {p.message && <p className="ax-status-msg">{p.message}</p>}
      {p.payments.some((x)=>x.externalReturnRecordId)&&<section className="ax-panel ax-return-note" role="note"><div className="ax-return-title"><JobSummaryIcon name="payments"/><strong>Returned outside Razorpay</strong><StatusBadge label="Reported by owner"/></div><span className="ax-return-guard"><JobSummaryIcon name="shield"/>Check return before refunding</span><details><summary>Details</summary><p className="ax-note">Linked payments share one return record; no individual split is recorded. Provider capture and refund amounts are unchanged. Further provider refunds are blocked pending reconciliation.</p></details></section>}
      <ListPane
        rows={rows}
        columns={cols}
        loading={p.loading}
        error={p.error}
        onOpen={(x) => { setOpenId(x.id); setAckId(null); setConfirmId(null); setReason(""); }}
        listClassName="ax-list--money"
        empty={p.payments.length ? { title: "Nothing matches these filters", body: "Clear the search or pick a different status." } : { title: "No payments yet", body: "Payments show here as customers pay." }}
      />
      {p.footer}
      {open && (
        <Drawer eyebrow={formatDateTime(open.createdAt)} title={`${formatPaise(open.amount)} · ${buyer(open)}`} onClose={() => setOpenId(null)} portal>
          <div className="kv"><span>Method</span><span>{methodLabel(open.method)}</span></div>
          <div className="kv"><span>Status</span><span>{open.externalReturnRecordId ? "Returned outside Razorpay" : open.status === "pending" || open.status === "processing" ? "To confirm" : statusLabel(open.status)}</span></div>
          {open.invoiceId ? <div className="kv"><span>Bill</span><span>{p.invoiceNos?.[open.invoiceId] || "Bill"}</span></div> : null}
          {open.manualReference ? <div className="kv"><span>Reference</span><span>{open.manualReference}</span></div> : null}
          <div className="ax-row-actions" style={{ marginTop: 20, flexWrap: "wrap" }}>
            {(open.status === "pending" || open.status === "processing") && open.method === "upi_manual" && (ackId === open.id ? (
              <span className="ax-confirm-panel">
                <span className="ax-confirm-q">Money seen in the account?</span>
                <span className="ax-confirm-buttons">
                  <button type="button" className="ax-button ax-button--primary" disabled={p.confirmingId === open.id} onClick={() => { p.onConfirmReceived(open); setAckId(null); }}>
                    {p.confirmingId === open.id ? "Confirming" : "Yes, confirm received"}
                  </button>
                  <button type="button" className="ax-button" onClick={() => setAckId(null)}>Not yet</button>
                </span>
              </span>
            ) : (
              <button type="button" className="ax-button ax-button--primary" onClick={() => setAckId(open.id)}>Confirm received</button>
            ))}
            {open.invoiceId && <button type="button" className="ax-button" onClick={() => p.onOpenInvoice(open.invoiceId ?? "")}>Open bill</button>}
            {open.status === "completed" && !open.externalReturnRecordId && (confirmId === open.id ? (
              <span className="ax-confirm-panel" style={{ display: "flex", flexDirection: "column", alignItems: "stretch", width: "100%", gap: 8 }}>
                <input placeholder="Reason for refund" value={reason} onChange={(e) => setReason(e.target.value)} aria-label="Refund reason" style={{ width: "100%", minHeight: 44 }} />
                <span className="ax-confirm-buttons">
                  <button type="button" className="ax-button ax-button--danger" disabled={p.refundingId === open.id || !reason.trim()} onClick={() => p.onRefund(open.id, reason.trim())}>
                    {p.refundingId === open.id ? "Refunding" : "Refund"}
                  </button>
                  <button type="button" className="ax-button" onClick={() => { setConfirmId(null); setReason(""); }}>Keep</button>
                </span>
              </span>
            ) : (
              <button type="button" className="ax-linkbtn" onClick={() => { setConfirmId(open.id); setReason(""); }}>Refund this payment</button>
            ))}
          </div>
          {p.message && <p className="ax-status-msg">{p.message}</p>}
        </Drawer>
      )}
    </div>
  );
}

/* ---------------- Invoices ---------------- */

type BillFilter = InvoiceStatus | "" | "club";
const INVOICE_FILTERS: { value: BillFilter; label: string }[] = [
  { value: "", label: "All" },
  { value: "issued", label: "Issued" },
  { value: "paid", label: "Paid" },
  { value: "club", label: "Club" },
  { value: "void", label: "Void" },
];
type BillRow = Pick<Invoice, "id" | "invoiceNumber" | "customerId" | "status" | "total" | "issuedAt"> & {
  customerName?: string;
  customerSnapshot?: Invoice["customerSnapshot"];
  shared?: boolean;
  paymentId?: string | null;
  storeOrderId?: string | null;
  settlementKind?: Invoice["settlementKind"];
  vehicleSnapshot?: Invoice["vehicleSnapshot"];
  lineItems?: Pick<Invoice["lineItems"][number], "description">[];
};
const isClubBill = (i: BillRow) => i.settlementKind === "membership_covered";
/** What the bill itself says: the stored status stays "issued" after the money is taken. */
export const billState = (i: BillRow): InvoiceStatus =>
  invoiceIsPaid({ status: i.status, paymentId: i.paymentId ?? null, ...(i.storeOrderId ? { storeOrderId: i.storeOrderId } : {}) }) ? "paid" : i.status;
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
  onAddPast?: (() => void) | undefined;
  children?: React.ReactNode;
}) {
  const q = p.search.trim().toLowerCase();
  const billTo = (i: BillRow) => i.customerName ?? i.customerSnapshot?.name ?? (i.customerId ? p.names[i.customerId] ?? "Customer" : "Counter sale");
  const car = (i: BillRow) => { const v = i.vehicleSnapshot; return v ? (v.model || vehicleSnapshotLabel(v) || v.registrationNumber || "") : ""; };
  const rows = p.invoices.filter((inv) => {
    if (p.status === "club" ? !isClubBill(inv) : p.status && billState(inv) !== p.status) return false;
    if (!q) return true;
    return [inv.invoiceNumber, inv.id, billTo(inv), inv.vehicleSnapshot?.registrationNumber, car(inv)].filter(Boolean).join(" ").toLowerCase().includes(q);
  });
  const paidBy = (i: BillRow) => {
    if (isClubBill(i)) return "Club";
    const m = i.paymentId ? p.methods?.[i.paymentId] : undefined;
    return m && m !== i.paymentId ? methodLabel(m) : "";
  };
  const cols: Column<BillRow>[] = [
    { key: "no", head: "Bill", kind: "data", width: "minmax(0, 1.1fr)", cell: (i) => (
      <span className="ax-cust-cell"><span>{i.invoiceNumber || "Draft"}</span><span className="ax-cust-sub">{i.issuedAt ? formatDate(i.issuedAt) : "Not issued"}</span></span>
    ) },
    { key: "who", head: "Customer", kind: "strong", width: "minmax(0, 1.3fr)", cell: billTo },
    { key: "car", head: "Car", kind: "muted", width: "minmax(0, .9fr)", cell: (i) => car(i) },
    { key: "work", head: "Work", kind: "muted", width: "minmax(0, 1.6fr)", cell: (i) => billWork(i.lineItems) },
    { key: "total", head: "Amount", kind: "data", align: "end", width: "minmax(0, .8fr)", cell: (i) => (isClubBill(i) && i.total === 0 ? "Club" : formatPaise(i.total)) },
    { key: "by", head: "Paid by", kind: "muted", width: "minmax(0, .7fr)", cell: paidBy },
    { key: "status", head: "State", width: "100px", cell: (i) => <StatusBadge label={billState(i)} /> },
  ];
  const head = <PageHead eyebrow="Money" title="Bills" />;
  if (p.error) return <div className="ax-page">{head}<div className="ax-panel ax-empty" role="alert"><p className="ax-title">Records unavailable</p><p>{officeError(p.error)}</p><button type="button" className="ax-button" onClick={() => window.location.reload()}>Retry</button></div></div>;
  if (p.loading) return <div className="ax-page">{head}<div className="ax-panel" role="status">Loading records...</div></div>;
  return (
    <div className="ax-page">
      {head}
      {p.children}
      <Toolbar count={{ shown: rows.length, total: p.invoices.length }}>
        <input className="ax-search" type="search" aria-label="Search bills" placeholder="Bill number, customer or car" value={p.search} onChange={(e) => p.onSearch(e.target.value)} />
        {p.onAddPast ? <button type="button" className="ax-linkbtn" style={{ background: "none", border: 0, boxShadow: "none", width: "auto", minHeight: 44, padding: "0 4px", whiteSpace: "nowrap", alignSelf: "flex-start" }} onClick={p.onAddPast}>Add a past service</button> : null}
      </Toolbar>
      <Segmented value={p.status} options={INVOICE_FILTERS} onChange={p.onStatus} />
      <ListPane
        rows={rows}
        columns={cols}
        loading={p.loading}
        error={p.error}
        onOpen={(i) => p.onOpen(i.id,i.shared)}
        listClassName="ax-list--invoices"
        empty={p.invoices.length ? { title: "Nothing matches these filters", body: "Clear the search or pick a different filter." } : { title: "No bills yet", body: "A bill is made when a car is handed over and billed." }}
      />
    </div>
  );
}

/* ---------------- Audit log ---------------- */

export function AuditView(p: {
  entries: AuditLog[];
  loading: boolean;
  error: string | null;
  who: Names;
  labels?: Names;
}) {
  const [search, setSearch] = useState("");
  const [action, setAction] = useState("");
  const [entityType, setEntityType] = useState("");
  const [date, setDate] = useState("");
  const [actor, setActor] = useState("");
  const actors = Array.from(new Set(p.entries.map((e) => e.performedBy)));
  const [selected, setSelected] = useState<AuditLog | null>(null);
  const actions = Array.from(new Set(p.entries.map((e) => e.action))).sort();
  const types = Array.from(new Set(p.entries.map((e) => e.entityType))).sort();
  const q = search.trim().toLowerCase();
  const rows = p.entries.filter((e) => {
    if (actor && e.performedBy !== actor) return false;
    if (action && e.action !== action) return false;
    if (entityType && e.entityType !== entityType) return false;
    if (date && e.createdAt.slice(0, 10) !== date) return false;
    if (q && ![auditActor(e, p.who), auditTarget(e, p.labels).label, auditVerb(e), e.entityId].filter(Boolean).join(" ").toLowerCase().includes(q)) return false;
    return true;
  });
  const cols: Column<AuditLog>[] = [
    { key: "when", head: "When", kind: "muted", width: "170px", cell: (e) => formatDateTime(e.createdAt) },
    { key: "story", head: "What happened", width: "minmax(0, 1fr)", cell: (e) => {
      const target = auditTarget(e, p.labels);
      return <span style={{ whiteSpace: "normal", overflowWrap: "anywhere", display: "block", padding: "12px 0" }}><strong>{auditActor(e, p.who)}</strong> <span className="ax-sub" style={{ display: "inline" }}>({e.metadata?.automatic ? "automatic" : statusLabel(e.performedByRole)})</span> {auditVerb(e)} {target.href ? <Link href={target.href} onClick={(event) => event.stopPropagation()}>{target.label}</Link> : target.label}.<span className="ax-sub">{String(e.after?.reason ?? e.after?.rejectionReason ?? "")}</span></span>;
    } },
  ];
  if (p.error) return <div className="ax-page"><PageHead eyebrow="Set up" title="Audit log" /><div className="ax-panel ax-empty" role="alert"><p className="ax-title">Records unavailable</p><p>{officeError(p.error)}</p><button type="button" className="ax-button" onClick={() => window.location.reload()}>Retry</button></div></div>;
  if (p.loading) return <div className="ax-page"><PageHead eyebrow="Set up" title="Audit log" /><div className="ax-panel" role="status">Loading records...</div></div>;
  return (
    <div className="ax-page">
      <PageHead eyebrow="Set up" title="Audit log" />
      <p className="ax-note" style={{ marginTop: 0 }}>Every price, payment, bill and stage change is kept here. Nobody can edit or delete a line.</p>
      <Toolbar count={{ shown: rows.length, total: p.entries.length }}>
        <input className="ax-search" type="search" aria-label="Search audit entries" placeholder="Search by person, car or bill" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select value={actor} onChange={(e) => setActor(e.target.value)} aria-label="Actor">
          <option value="">Everyone</option>
          {actors.map((id) => <option key={id} value={id}>{p.who[id] || p.entries.find((e) => e.performedBy === id)?.performedByName || `Account ${id.slice(0, 8)}`}</option>)}
        </select>
        <select value={action} onChange={(e) => setAction(e.target.value)} aria-label="Action">
          <option value="">All actions</option>
          {actions.map((a) => <option key={a} value={a}>{auditVerb({ action: a } as AuditLog)}</option>)}
        </select>
        <select value={entityType} onChange={(e) => setEntityType(e.target.value)} aria-label="Record type">
          <option value="">All records</option>
          {types.map((t) => <option key={t} value={t}>{statusLabel(t)}</option>)}
        </select>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Date" />
      </Toolbar>
      <ListPane
        rows={rows}
        columns={cols}
        loading={p.loading}
        error={p.error}
        onOpen={setSelected}
        empty={p.entries.length ? { title: "Nothing matches these filters", body: "Clear a filter to see more." } : { title: "No entries yet", body: "Changes made by staff and the system will appear here." }}
      />
      {selected && (
        <Drawer eyebrow={formatDateTime(selected.createdAt)} title={`${auditActor(selected, p.who)} ${auditVerb(selected)} ${auditTarget(selected, p.labels).label}`} onClose={() => setSelected(null)}>
          <div className="kv"><span>Record</span><span>{statusLabel(selected.entityType)} · <span className="ax-data">{selected.entityId}</span></span></div>
          <div className="kv"><span>By</span><span>{auditActor(selected, p.who)} ({statusLabel(selected.performedByRole)})</span></div>
          <div className="kv"><span>Studio</span><span>{selected.studioId ?? "Whole business"}</span></div>
          <p className="ax-label" style={{ marginTop: 20 }}>Before</p>
          <pre className="ax-code">{selected.before ? JSON.stringify(selected.before, null, 2) : "Nothing (new record)"}</pre>
          <p className="ax-label">After</p>
          <pre className="ax-code">{selected.after ? JSON.stringify(selected.after, null, 2) : "Nothing (removed)"}</pre>
        </Drawer>
      )}
    </div>
  );
}


/* ---------------- Refund recovery work ---------------- */

const REFUND_STATUS_LABEL:Record<string,string>={awaiting_second_approval:"Waiting for you to confirm",reserved:"Ready to send",submitting:"Sending",submitted:"Sent to Razorpay",accepted:"Accepted by Razorpay",ambiguous:"Needs checking",failed:"On hold"};
/** Rule C: confirm or decline a refund above Rs 5,000, with a note that goes on the record. */
function SecondApproval({busy,onDecide}:{busy:boolean;onDecide:(decision:"approve"|"decline",note:string)=>void}){
 const[note,setNote]=useState("");
 const ready=note.trim().length>=3&&!busy;
 return <div className="ax-confirm-panel"><label className="ax-field"><span>Note for the record</span><input className="ax-input" value={note} maxLength={300} placeholder="What you checked" onChange={e=>setNote(e.target.value)}/></label><div className="ax-confirm-buttons"><button type="button" className="ax-button ax-button--primary" disabled={!ready} onClick={()=>onDecide("approve",note.trim())}>{busy?"Saving…":"Confirm refund"}</button><button type="button" className="ax-button" disabled={!ready} onClick={()=>onDecide("decline",note.trim())}>Decline</button></div></div>;
}
export function RefundWorkPanel(p:{work:RefundWork|null;loading:boolean;error:string|null;running:boolean;reconciling?:boolean;actionsEnabled:boolean;names?:Names;onRun:()=>void;onReconcile?:()=>void;onContinueScan?:()=>void;onOpenInvoice:(id:string)=>void;decidingId?:string|null;onDecide?:(requestId:string,decision:"approve"|"decline",note:string)=>void}){
 const[confirmSend,setConfirmSend]=useState(false);
 if(p.error)return <div className="ax-panel" role="alert"><strong>Can't load refunds</strong><p>{officeError(p.error)}</p></div>;
 if(p.loading||!p.work)return <div className="ax-panel" role="status">Checking refunds…</div>;
 const{requests,reviewPayments,legacyClaims,legacyScanComplete}=p.work;
 if(!requests.length&&!reviewPayments.length&&!legacyClaims.length&&legacyScanComplete)return null;
 const count=requests.length+reviewPayments.length+legacyClaims.length;
 return <section className="ax-panel ax-rw ax-rw-simple" aria-label="Refunds"><header className="ax-rw-simple-head"><div className="ax-return-title"><JobSummaryIcon name="payments"/><strong>Refunds</strong><span className="ax-muted">{count}{legacyScanComplete?'':'+'} to review</span></div>{legacyClaims.length>0&&p.onReconcile?<button type="button" className="ax-button" disabled={p.reconciling||!p.actionsEnabled} onClick={p.onReconcile}>{p.reconciling?'Checking…':'Check status'}</button>:null}</header>
 {requests.map(r=><div key={r.id} className="ax-rw-row"><div><strong>{(r.amountPaise===null||r.amountPaise===undefined)?'-':formatPaise(r.amountPaise)}</strong> <StatusBadge label={REFUND_STATUS_LABEL[r.status]??'Needs checking'}/>{r.createdAt&&['reserved','failed','ambiguous','awaiting_second_approval'].includes(r.status)&&refundStartOverdue(r.createdAt,new Date().toISOString())?<> <StatusBadge label="Over 2 working days"/></>:null}{r.status==='awaiting_second_approval'&&p.onDecide?<SecondApproval busy={p.decidingId===r.id} onDecide={(d,n)=>p.onDecide?.(r.id,d,n)}/>:null}</div><div className="ax-row-actions">{r.bookingId?<Link className="ax-button" href={`/bookings/${r.bookingId}`}>Booking</Link>:r.jobId?<Link className="ax-button" href={`/jobs/${r.jobId}`}>Job</Link>:null}<details className="ax-rw-details"><summary>Details</summary><span>{r.updatedAt?formatDateTime(r.updatedAt):''}</span>{r.lastError?<p>{r.lastError}</p>:null}{r.providerRefundId?<p>{r.providerRefundId}</p>:null}</details></div></div>)}
 {legacyClaims.map(c=><div key={c.paymentId} className="ax-rw-row"><div><strong>{(c.amount===null||c.amount===undefined)?'-':formatPaise(c.amount)}</strong> <StatusBadge label={c.reconcileState==='held'?'On hold':'Check refund record'}/></div><div className="ax-row-actions"><Link className="ax-button" href={`/payments?search=${c.paymentId}`}>Payment</Link><details className="ax-rw-details"><summary>Details</summary><p>Payment status: {statusLabel(c.paymentStatus??'unknown')}</p><p>{c.claimedAt?formatDateTime(c.claimedAt):''}</p>{c.reconcileNote?<p>{c.reconcileNote}</p>:null}<p>Checks provider status; never submits a new refund.</p></details></div></div>)}
 {reviewPayments.map(x=><div key={x.id} className="ax-rw-row"><div><strong>{(x.refundAmount===null||x.refundAmount===undefined)?'-':formatPaise(x.refundAmount)}</strong> <StatusBadge label="Check invoice"/></div><div className="ax-row-actions">{x.invoiceId?<button type="button" className="ax-button" onClick={()=>p.onOpenInvoice(x.invoiceId??'')}>Invoice</button>:<Link className="ax-button" href={`/payments?search=${x.id}`}>Payment</Link>}<details className="ax-rw-details"><summary>Details</summary><p>{(x.amount===null||x.amount===undefined)?'':`${formatPaise(x.amount)} captured`}</p><p>{x.customerId?p.names?.[x.customerId]??'Customer':''}</p><p>{x.invoiceId?'Linked invoice needs review.':'No linked invoice. Check the payment record.'}</p></details></div></div>)}
 {!legacyScanComplete&&p.onContinueScan?<button type="button" className="ax-button" disabled={p.reconciling} onClick={p.onContinueScan}>Load older records</button>:null}
 {requests.length>0?<div className="ax-rw-send">{confirmSend?<div className="ax-confirm-panel"><span>Send reserved refunds to Razorpay?</span><div className="ax-confirm-buttons"><button type="button" className="ax-button ax-button--danger" disabled={p.running||!p.actionsEnabled} onClick={()=>{setConfirmSend(false);p.onRun()}}>Confirm send refunds</button><button type="button" className="ax-button" onClick={()=>setConfirmSend(false)}>Go back</button></div></div>:<button type="button" className="ax-button" disabled={p.running||!p.actionsEnabled} onClick={()=>setConfirmSend(true)}>{p.running?'Sending…':'Send ready refunds'}</button>}</div>:null}
 {!p.actionsEnabled?<span className="ax-muted">Refund actions unavailable</span>:null}
 </section>;
}
