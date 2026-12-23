"use client";

// One store order, opened from the list: what was bought and paid, and the less common steps. Refunds and exchanges are admin only.
import { useState } from "react";
import { STORE_EXCHANGE_DAYS, STORE_REFUND_REASON_TEXT, storeExchangeProblem, storeLineQtyLeft, storeLineValuePaise, storeOrderNeedsFitting, storeOrderNextSteps } from "@autodeck/core";
import type { StoreLineInput, StoreOrderLine, StoreProduct, StoreRefundReason } from "@autodeck/core";
import { Drawer } from "./Office";
import { PayFields, StoreItemPicker, linesTotal, payInput } from "./store-parts";
import { formatDate, formatDateTime, formatPaise } from "../lib/format";
import { newClientKey, type AdminStoreOrder, type FittingVisit, type StorePayInput } from "../lib/store-service";

export interface OrderActions {
  onPay: (o: AdminStoreOrder, payment: StorePayInput, finish: boolean) => void;
  onCancel: (o: AdminStoreOrder) => void;
  onLink: (o: AdminStoreOrder, jobId: string | null) => void;
  onRefund: (o: AdminStoreOrder, r: { reason: StoreRefundReason; note: string; lines?: StoreLineInput[]; clientKey: string }) => void;
  onExchange: (o: AdminStoreOrder, x: StoreLineInput & { lines: StoreLineInput[]; payment?: StorePayInput; clientKey: string }) => void;
  onOpenBill: (id: string) => void;
  onOpenJob: (id: string) => void;
}

const lineName = (l: StoreOrderLine) => `${l.name} (${l.variantLabel})`;
const keyOf = (l: { productId: string; variantId: string }) => `${l.productId}:${l.variantId}`;

function Payment({ o, busy, onPay }: { o: AdminStoreOrder; busy: boolean; onPay: OrderActions["onPay"] }) {
  const [pay, setPay] = useState<StorePayInput>({ method: "cash" });
  const finish = storeOrderNextSteps(o).includes("completed") && !storeOrderNeedsFitting(o);
  return (
    <section className="ax-panel">
      <span className="ax-label">Take payment</span>
      <div className="ax-form-section">
        <PayFields value={pay} disabled={busy} onChange={setPay} />
        <button type="button" className="ax-button ax-button--primary" disabled={busy} onClick={() => onPay(o, payInput(pay), finish)}>{`Take ${formatPaise(o.totalPaise)}${finish ? " and finish" : ""}`}</button>
      </div>
    </section>
  );
}

function Fitting({ o, visits, busy, onLink, onOpenJob }: { o: AdminStoreOrder; visits: FittingVisit[]; busy: boolean } & Pick<OrderActions, "onLink" | "onOpenJob">) {
  const mine = o.customerId ? visits.filter((v) => v.customerId === o.customerId) : visits;
  return (
    <section className="ax-panel">
      <span className="ax-label">Fitting</span>
      <div className="ax-form-section">
        {o.fittingJobId ? null : <p className="ax-note">{mine.length ? "Choose the visit that fits this part." : "Book this customer's car in first. Its visit then shows here."}</p>}
        {mine.length || o.fittingJobId ? (
          <select value={o.fittingJobId ?? ""} aria-label="Visit that fits the part" disabled={busy} onChange={(e) => onLink(o, e.target.value || null)}>
            <option value="">No visit chosen</option>
            {o.fittingJobId && !mine.some((v) => v.jobId === o.fittingJobId) ? <option value={o.fittingJobId}>Visit chosen</option> : null}
            {mine.map((v) => <option key={v.jobId} value={v.jobId}>{v.label}</option>)}
          </select>
        ) : null}
        {!o.paid ? <p className="ax-note">Take the payment before fitting starts.</p> : null}
        {o.fittingJobId ? <button type="button" className="ax-svc-link" onClick={() => onOpenJob(o.fittingJobId!)}>Open the visit</button> : null}
      </div>
    </section>
  );
}

function Refund({ o, busy, onRefund, onClose }: { o: AdminStoreOrder; busy: boolean; onRefund: OrderActions["onRefund"]; onClose: () => void }) {
  const given = o.status === "completed";
  const [reason, setReason] = useState<StoreRefundReason>(given ? "faulty" : "not_supplied");
  const [note, setNote] = useState("");
  const [qty, setQty] = useState<Record<string, number>>({});
  const [clientKey] = useState(newClientKey);
  const lines = o.lines.filter((l) => (qty[keyOf(l)] ?? 0) > 0).map((l) => ({ productId: l.productId, variantId: l.variantId, quantity: qty[keyOf(l)]! }));
  const allBack = !given || o.lines.every((l) => (l.refundedQty ?? 0) + (qty[keyOf(l)] ?? 0) === l.quantity);
  const amount = (given ? o.lines.reduce((n, l) => n + storeLineValuePaise(l, qty[keyOf(l)] ?? 0), 0) : o.lines.reduce((n, l) => n + l.linePaise - (l.discountPaise ?? 0), 0)) + (allBack ? o.deliveryPaise : 0);
  const ready = note.trim().length >= 3 && (!given || lines.length > 0);
  return (
    <section className="ax-panel">
      <span className="ax-label">Refund</span>
      <div className="ax-form-section">
        {given ? (
          <>
            <select value={reason} aria-label="Why the refund" disabled={busy} onChange={(e) => setReason(e.target.value as StoreRefundReason)}>
              {(["faulty", "wrong_item"] as const).map((r) => <option key={r} value={r}>{STORE_REFUND_REASON_TEXT[r]}</option>)}
            </select>
            {o.lines.filter((l) => storeLineQtyLeft(l) > 0).map((l) => (
              <label key={keyOf(l)} className="ax-note">{lineName(l)}
                <select value={qty[keyOf(l)] ?? 0} disabled={busy} onChange={(e) => setQty({ ...qty, [keyOf(l)]: Number(e.target.value) })}>
                  {Array.from({ length: storeLineQtyLeft(l) + 1 }, (_, n) => <option key={n} value={n}>{n === 0 ? "Keep" : `Refund ${n}`}</option>)}
                </select>
              </label>
            ))}
            <p className="ax-note">{reason === "faulty" ? "Faulty items do not go back on sale." : "The wrong item goes back on sale."} For a change of mind, use Exchange.</p>
          </>
        ) : <p className="ax-note">The whole order is refunded and cancelled. The items go back on sale.</p>}
        <input value={note} placeholder="What happened?" aria-label="Refund note" maxLength={300} disabled={busy} onChange={(e) => setNote(e.target.value)} />
        <p className="ax-note">Give the money back first, then record it here.</p>
        <div className="ax-panel-actions">
          <button type="button" className="ax-button ax-button--danger" disabled={busy || !ready} onClick={() => onRefund(o, { reason, note: note.trim(), ...(given ? { lines } : {}), clientKey })}>{`Record ${formatPaise(amount)} refund`}</button>
          <button type="button" className="ax-button" disabled={busy} onClick={onClose}>Close</button>
        </div>
      </div>
    </section>
  );
}

function Exchange({ o, products, busy, onExchange, onClose }: { o: AdminStoreOrder; products: StoreProduct[]; busy: boolean; onExchange: OrderActions["onExchange"]; onClose: () => void }) {
  const can = o.lines.filter((l) => storeExchangeProblem(o, l, 1, Date.now()) === null);
  const [back, setBack] = useState(can[0] ? keyOf(can[0]) : "");
  const [quantity, setQuantity] = useState(1);
  const [unused, setUnused] = useState(false);
  const [lines, setLines] = useState<StoreLineInput[]>([]);
  const [pay, setPay] = useState<StorePayInput>({ method: "cash" });
  const [clientKey] = useState(newClientKey);
  const from = can.find((l) => keyOf(l) === back);
  if (!from) return null;
  const credit = storeLineValuePaise(from, quantity), diff = linesTotal(products, lines) - credit;
  return (
    <section className="ax-panel">
      <span className="ax-label">Exchange</span>
      <div className="ax-form-section">
        <div className="ax-form-pair">
          <select value={back} aria-label="Item coming back" disabled={busy} onChange={(e) => { setBack(e.target.value); setQuantity(1); }}>
            {can.map((l) => <option key={keyOf(l)} value={keyOf(l)}>{lineName(l)}</option>)}
          </select>
          <select value={quantity} aria-label="How many come back" disabled={busy} onChange={(e) => setQuantity(Number(e.target.value))}>
            {Array.from({ length: storeLineQtyLeft(from) }, (_, n) => <option key={n} value={n + 1}>{n + 1}</option>)}
          </select>
        </div>
        <label style={{ display: "flex", alignItems: "center", gap: 10, minHeight: 44 }}>
          <input type="checkbox" checked={unused} disabled={busy} onChange={(e) => setUnused(e.target.checked)} style={{ appearance: "auto", width: 20, height: 20, minHeight: 0, padding: 0, margin: 0, flex: "none", accentColor: "var(--ad-accent)" }} />
          <span>Unused, in its packing, with the bill</span>
        </label>
        <span className="ax-note">Swap for</span>
        <StoreItemPicker products={products} lines={lines} fitted={false} disabled={busy} onChange={setLines} />
        <div className="kv"><span>{formatPaise(credit)} counts towards it. To pay</span><strong className="ax-data">{formatPaise(Math.max(0, diff))}</strong></div>
        {lines.length > 0 && diff < 0 ? <p className="ax-note" role="status">Choose items of the same price or more. An exchange gives no money back.</p> : null}
        {diff > 0 && lines.length > 0 ? <PayFields value={pay} disabled={busy} onChange={setPay} /> : null}
        <div className="ax-panel-actions">
          <button type="button" className="ax-button ax-button--primary" disabled={busy || !unused || lines.length === 0 || diff < 0}
            onClick={() => onExchange(o, { productId: from.productId, variantId: from.variantId, quantity, lines, ...(diff > 0 ? { payment: payInput(pay) } : {}), clientKey })}>Exchange</button>
          <button type="button" className="ax-button" disabled={busy} onClick={onClose}>Close</button>
        </div>
      </div>
    </section>
  );
}

export function StoreOrderPanel(p: { order: AdminStoreOrder; products: StoreProduct[]; visits: FittingVisit[]; isAdmin: boolean; busy: boolean; error: string | null; onClose: () => void } & OrderActions) {
  const o = p.order;
  const [form, setForm] = useState<"refund" | "exchange" | "cancel" | null>(null);
  const open = storeOrderNextSteps(o).length > 0;
  const canCancel = open && !o.paid;
  const canRefund = p.isAdmin && o.paid && o.status !== "cancelled" && o.lines.some((l) => storeLineQtyLeft(l) > 0);
  const canExchange = p.isAdmin && o.lines.some((l) => storeExchangeProblem(o, l, 1, Date.now()) === null);
  return (
    <Drawer eyebrow={formatDateTime(o.createdAt)} title={o.number} onClose={p.onClose} portal>
      {p.error ? <p className="ax-status-msg ax-status-msg--warn" role="alert">{p.error}</p> : null}
      <section className="ax-panel">
        {o.lines.map((l) => (
          <div key={keyOf(l)} className="kv">
            <span>{l.quantity} × {lineName(l)}{l.exchangedQty ? ` · ${l.exchangedQty} exchanged` : ""}{l.refundedQty ? ` · ${l.refundedQty} refunded` : ""}</span>
            <span className="ax-data">{formatPaise(l.linePaise)}</span>
          </div>
        ))}
        {o.discountPaise > 0 ? <div className="kv"><span>Discount: {o.discountReason}</span><span className="ax-data">-{formatPaise(o.discountPaise)}</span></div> : null}
        {o.exchangeOf ? <div className="kv"><span>Exchanged from {o.exchangeOf.number}</span><span className="ax-data">-{formatPaise(o.exchangeOf.creditPaise)}</span></div> : null}
        {o.deliveryPaise > 0 ? <div className="kv"><span>Delivery</span><span className="ax-data">{formatPaise(o.deliveryPaise)}</span></div> : null}
        <div className="kv"><strong>{o.paid ? "Paid" : "To pay"}</strong><strong className="ax-data">{formatPaise(o.totalPaise)}</strong></div>
        {o.refunds.map((r) => <div key={r.id} className="kv"><span>Refunded {formatDate(r.at)}: {STORE_REFUND_REASON_TEXT[r.reason]}, {r.note}</span><span className="ax-data">-{formatPaise(r.amountPaise)}</span></div>)}
        {o.giftNote ? <p className="ax-note">Wrap as a gift. Note: {o.giftNote}</p> : null}
        {o.cancelsAt ? <p className="ax-note">Cancels by itself on {formatDate(o.cancelsAt)} if not collected.</p> : null}
        {o.exchangeUntil && canExchange ? <p className="ax-note">Can be exchanged until {formatDate(o.exchangeUntil)} ({STORE_EXCHANGE_DAYS} days).</p> : null}
        <div className="ax-panel-actions" style={{ gap: "0 20px" }}>
          {o.invoiceId ? <button type="button" className="ax-svc-link" onClick={() => p.onOpenBill(o.invoiceId!)}>Bill {o.invoiceNumber}</button> : null}
          {o.customerPhone ? <a className="ax-svc-link" href={`tel:${o.customerPhone}`}>Call</a> : null}
          {canExchange && form !== "exchange" ? <button type="button" className="ax-svc-link" disabled={p.busy} onClick={() => setForm("exchange")}>Exchange</button> : null}
          {canRefund && form !== "refund" ? <button type="button" className="ax-svc-link" disabled={p.busy} onClick={() => setForm("refund")}>Refund</button> : null}
          {canCancel && form !== "cancel" ? <button type="button" className="ax-svc-link" disabled={p.busy} onClick={() => setForm("cancel")}>Cancel order</button> : null}
        </div>
      </section>
      {form === "cancel" && canCancel ? (
        <section className="ax-panel">
          <p style={{ margin: 0 }}>Cancel {o.number}? The items go back on sale and the customer is told.</p>
          <div className="ax-panel-actions" style={{ marginTop: 12 }}>
            <button type="button" className="ax-button ax-button--danger" disabled={p.busy} onClick={() => p.onCancel(o)}>Yes, cancel {o.number}</button>
            <button type="button" className="ax-button" onClick={() => setForm(null)}>Keep it</button>
          </div>
        </section>
      ) : null}
      {form === "refund" && canRefund ? <Refund o={o} busy={p.busy} onRefund={p.onRefund} onClose={() => setForm(null)} /> : null}
      {form === "exchange" && canExchange ? <Exchange o={o} products={p.products} busy={p.busy} onExchange={p.onExchange} onClose={() => setForm(null)} /> : null}
      {open && storeOrderNeedsFitting(o) ? <Fitting o={o} visits={p.visits} busy={p.busy} onLink={p.onLink} onOpenJob={p.onOpenJob} /> : null}
      {open && !o.paid ? <Payment o={o} busy={p.busy} onPay={p.onPay} /> : null}
    </Drawer>
  );
}
