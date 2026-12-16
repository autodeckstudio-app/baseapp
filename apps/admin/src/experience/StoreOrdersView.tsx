"use client";

// Store orders for the counter: who ordered, how they get it, and the next step. Completing an order needs the payment taken.
import { useState } from "react";
import { storeOrderHeadline, storeOrderNextSteps } from "@autodeck/core";
import { PageHead } from "./Office";
import { formatDateTime, formatPaise } from "../lib/format";
import { storeStepAction } from "../lib/store-admin";
import type { AdminStoreOrder } from "../lib/store-service";

type Filter = "open" | "done" | "all";
const OPEN = new Set(["placed", "packed", "ready", "out_for_delivery"]);
const fitDay = (d: string) => new Date(`${d}T00:00:00+05:30`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

/** A plain text link. Inline so list and form button styles do not turn it into a box. */
const LINK = { background: "none", border: 0, boxShadow: "none", width: "auto", minHeight: 0, height: "auto", padding: "11px 0", whiteSpace: "nowrap" } as const;

export function StoreOrdersView(p: {
  orders: AdminStoreOrder[];
  loading: boolean;
  busy: boolean;
  error: string | null;
  message: string | null;
  onStep: (o: AdminStoreOrder, to: Exclude<AdminStoreOrder["status"], "placed">) => void;
  onPaid: (o: AdminStoreOrder) => void;
  onFinish: (o: AdminStoreOrder) => void;
}) {
  const [filter, setFilter] = useState<Filter>("open");
  const [confirmCancel, setConfirmCancel] = useState<string | null>(null);
  const open = p.orders.filter((o) => OPEN.has(o.status));
  const shown = filter === "open" ? open : filter === "done" ? p.orders.filter((o) => !OPEN.has(o.status)) : p.orders;
  const unpaid = open.filter((o) => !o.paid).reduce((n, o) => n + o.totalPaise, 0);

  const card = (o: AdminStoreOrder) => {
    const steps = storeOrderNextSteps(o).filter((s): s is Exclude<typeof s, "placed"> => s !== "placed");
    const forward = steps.filter((s) => s !== "cancelled");
    const canCancel = steps.includes("cancelled") && !o.paid;
    return (
      <li key={o.id} className="ax-list-row" style={{ alignItems: "flex-start" }}>
        <span className="ax-slot-main">
          <span className="ax-person-name">{o.number} · {storeOrderHeadline(o)}{o.paid ? " · paid" : ""}</span>
          <span className="ax-sub">{o.customerName ?? "Customer"}{o.customerPhone ? ` · ${o.customerPhone}` : ""} · {formatDateTime(o.createdAt)}</span>
          <span className="ax-sub">{o.lines.map((l) => `${l.quantity} × ${l.name} (${l.variantLabel})`).join(", ")}</span>
          <span className="ax-sub">{o.fulfilment === "deliver" ? `Deliver to ${o.address ?? "-"}` : `Collect at the studio · code ${o.collectionCode}`}{o.fittingDay ? ` · fitting preferred ${fitDay(o.fittingDay)}` : ""}</span>
          {o.note ? <span className="ax-sub">Note: {o.note}</span> : null}
          {OPEN.has(o.status) ? (
            <span style={{ display: "flex", flexWrap: "wrap", gap: 12, marginTop: 8, alignItems: "center" }}>
              {forward.map((to, i) => {
                const needsPay = to === "completed" && !o.paid;
                return (
                  <button key={to} type="button" className={i === 0 ? "ax-button ax-button--primary" : "ax-linkbtn"} style={i === 0 ? { whiteSpace: "nowrap" } : LINK} disabled={p.busy}
                    onClick={() => (needsPay ? p.onFinish(o) : p.onStep(o, to))}>
                    {needsPay ? `Take ${formatPaise(o.totalPaise)} and finish` : storeStepAction(to, o.fulfilment)}
                  </button>
                );
              })}
              {!o.paid && !forward.includes("completed") ? <button type="button" className="ax-linkbtn" style={LINK} disabled={p.busy} onClick={() => p.onPaid(o)}>Payment taken</button> : null}
              {canCancel ? (confirmCancel === o.id
                ? <><button type="button" className="ax-button" style={{ whiteSpace: "nowrap" }} disabled={p.busy} onClick={() => { setConfirmCancel(null); p.onStep(o, "cancelled"); }}>Yes, cancel {o.number}</button><button type="button" className="ax-linkbtn" style={LINK} onClick={() => setConfirmCancel(null)}>Keep it</button></>
                : <button type="button" className="ax-linkbtn" style={LINK} disabled={p.busy} onClick={() => setConfirmCancel(o.id)}>Cancel order</button>) : null}
            </span>
          ) : null}
        </span>
        <span className="ax-slot-amt">{formatPaise(o.totalPaise)}</span>
      </li>
    );
  };

  return (
    <div className="ax-page">
      <PageHead eyebrow="Money" title="Store orders" kpis={[{ value: open.length, label: "To do" }, { value: formatPaise(unpaid), label: "Still to take" }]} />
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
        ) : <ul className="ax-list">{shown.map(card)}</ul>}
      </section>
    </div>
  );
}
