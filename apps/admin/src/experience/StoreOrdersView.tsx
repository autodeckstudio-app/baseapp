"use client";

// Store orders for the counter: who ordered, how they get it, and the next step. Payment, fitting, refunds and exchanges are in the opened order.
import { useState, type ReactNode } from "react";
import { storeOrderHeadline, storeOrderNeedsFitting, storeOrderNextSteps } from "@autodeck/core";
import { PageHead } from "./Office";
import { formatDateTime, formatPaise } from "../lib/format";
import { storeStepAction } from "../lib/store-admin";
import { storeOrderCounts } from "./store-orders";
import type { AdminStoreOrder } from "../lib/store-service";

export type OrderStep = Exclude<AdminStoreOrder["status"], "placed">;
type Filter = "open" | "done" | "all";
const OPEN = new Set(["placed", "packed", "ready", "out_for_delivery"]);
const fitDay = (d: string) => new Date(`${d}T00:00:00+05:30`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

export function StoreOrdersView(p: {
  orders: AdminStoreOrder[];
  loading: boolean;
  busy: boolean;
  error: string | null;
  message: string | null;
  onStep: (o: AdminStoreOrder, to: OrderStep) => void;
  onOpen: (id: string) => void;
  /** The opened order, drawn over the list. */
  panel?: ReactNode;
}) {
  const [filter, setFilter] = useState<Filter>("open");
  const open = p.orders.filter((o) => OPEN.has(o.status));
  const shown = filter === "open" ? open : filter === "done" ? p.orders.filter((o) => !OPEN.has(o.status)) : p.orders;
  const unpaid = open.filter((o) => !o.paid).reduce((n, o) => n + o.totalPaise, 0);
  const counts = storeOrderCounts(p.orders);

  const card = (o: AdminStoreOrder) => {
    const fitted = storeOrderNeedsFitting(o);
    const next = storeOrderNextSteps(o).filter((s): s is OrderStep => s !== "placed" && s !== "cancelled")[0];
    return (
      <li key={o.id} className="ax-list-row" style={{ alignItems: "flex-start" }}>
        <span className="ax-slot-main">
          <span className="ax-person-name">{o.number} · {storeOrderHeadline(o)}{o.refundedPaise > 0 ? " · refunded" : o.paid ? " · paid" : ""}</span>
          <span className="ax-sub">{o.customerName ?? (o.channel === "counter" ? "Counter sale" : "Customer")}{o.customerPhone ? ` · ${o.customerPhone}` : ""} · {formatDateTime(o.createdAt)}</span>
          <span className="ax-sub">{o.lines.map((l) => `${l.quantity} × ${l.name} (${l.variantLabel})`).join(", ")}</span>
          {o.channel === "app" ? <span className="ax-sub">{o.fulfilment === "deliver" ? `Deliver to ${o.address ?? "-"}` : `Collect at the studio · code ${o.collectionCode}`}{o.fittingDay ? ` · fitting preferred ${fitDay(o.fittingDay)}` : ""}</span> : null}
          {fitted && next ? <span className="ax-sub">{o.fittingJobId ? "Visit chosen for fitting" : "Choose the visit that fits it"}</span> : null}
          {o.giftNote ? <span className="ax-sub">Wrap as a gift</span> : null}
          {o.note ? <span className="ax-sub">Note: {o.note}</span> : null}
          <span style={{ display: "flex", flexWrap: "wrap", gap: "0 20px", marginTop: 4, alignItems: "center" }}>
            {!next ? null : next === "completed" && !o.paid
              ? <button type="button" className="ax-svc-link" disabled={p.busy} onClick={() => p.onOpen(o.id)}>Take {formatPaise(o.totalPaise)}</button>
              : <button type="button" className="ax-svc-link" disabled={p.busy} onClick={() => p.onStep(o, next)}>{storeStepAction(next, o.fulfilment, fitted)}</button>}
            <button type="button" className="ax-svc-link" aria-label={`Details of ${o.number}`} onClick={() => p.onOpen(o.id)}>Details</button>
          </span>
        </span>
        <span className="ax-slot-amt">{formatPaise(o.totalPaise)}</span>
      </li>
    );
  };

  return (
    <div className="ax-page">
      <PageHead eyebrow="Money" title="Store orders" />
      <div className="ax-rep-tiles ax-store-tiles">
        <div className="ax-rep-tile"><span className="ax-rep-k">To pack</span><span className="ax-rep-v">{counts.toPack}</span><span className="ax-rep-s">New orders</span></div>
        <div className="ax-rep-tile"><span className="ax-rep-k">Out for delivery</span><span className="ax-rep-v">{counts.out}</span><span className="ax-rep-s">With our team</span></div>
        <div className="ax-rep-tile"><span className="ax-rep-k">Collect at studio</span><span className="ax-rep-v">{counts.toCollect}</span><span className="ax-rep-s">Ready</span></div>
      </div>
      {unpaid > 0 ? <p className="ax-note">Still to take: {formatPaise(unpaid)}</p> : null}
      {p.error && <p className="ax-status-msg ax-status-msg--warn" role="alert">{p.error}</p>}
      {p.message && <p className="ax-status-msg">{p.message}</p>}
      <section className="ax-panel">
        <div role="tablist" aria-label="Which orders" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {([["open", `To do (${open.length})`], ["done", "Done and cancelled"], ["all", "All"]] as const).map(([k, label]) => (
            <button key={k} type="button" role="tab" aria-selected={filter === k} className={filter === k ? "ax-chip ax-chip--accent" : "ax-chip"} onClick={() => setFilter(k)}>{label}</button>
          ))}
        </div>
        <p className="ax-note" style={{ marginTop: 8 }}>Customers pay at the studio or on delivery. Check the collection code before handing over.</p>
        {p.loading ? [0, 1, 2].map((i) => <div key={i} className="ax-skel ax-skel--row" />) : shown.length === 0 ? (
          <p className="ax-note">{filter === "open" ? "Nothing to do. New orders show here." : "No orders here yet."}</p>
        ) : <ul className="ax-list ax-store-list">{shown.map(card)}</ul>}
      </section>
      {p.panel}
    </div>
  );
}
