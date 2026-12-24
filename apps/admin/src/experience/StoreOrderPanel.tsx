"use client";

// One store order in the side panel: the next step first, then what was bought and paid, and the less common steps.
// Refunds and exchanges are admin only.
import { useState } from "react";
import { STORE_EXCHANGE_DAYS, STORE_REFUND_REASON_TEXT, storeExchangeProblem, storeLineQtyLeft, storeLineValuePaise, storeOrderHeadline, storeOrderNeedsFitting, storeOrderNextSteps } from "@autodeck/core";
import type { StoreLineInput, StoreOrderLine, StoreProduct, StoreRefundReason } from "@autodeck/core";
import { PayFields, StoreItemPicker, linesTotal, payInput } from "./store-parts";
import { formatDate, formatDateTime, formatPaise } from "../lib/format";
import { storeStepAction } from "../lib/store-admin";
import { newClientKey, type AdminStoreOrder, type FittingVisit, type StorePayInput } from "../lib/store-service";
import { Named, Note, Reach, Row, Rows, Sec, Tick } from "./office-kit";
import { SidePanel } from "./SidePanel";
import { Said, useSaving } from "./use-saving";

export type OrderStep = Exclude<AdminStoreOrder["status"], "placed">;
/** Every step returns when the server has saved it. */
export interface OrderActions {
  step: (o: AdminStoreOrder, to: OrderStep) => Promise<unknown>;
  pay: (o: AdminStoreOrder, payment: StorePayInput, finish: boolean) => Promise<unknown>;
  link: (o: AdminStoreOrder, jobId: string | null) => Promise<unknown>;
  refund: (o: AdminStoreOrder, r: { reason: StoreRefundReason; note: string; lines?: StoreLineInput[]; clientKey: string }) => Promise<unknown>;
  exchange: (o: AdminStoreOrder, x: StoreLineInput & { lines: StoreLineInput[]; payment?: StorePayInput; clientKey: string }) => Promise<unknown>;
}

const lineName = (l: StoreOrderLine) => (l.variantLabel ? `${l.name}, ${l.variantLabel}` : l.name);
const keyOf = (l: { productId: string; variantId: string }) => `${l.productId}:${l.variantId}`;
const fitDay = (d: string) => new Date(`${d}T00:00:00+05:30`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

function Refund({ o, busy, onRefund, onClose }: { o: AdminStoreOrder; busy: boolean; onRefund: (r: Parameters<OrderActions["refund"]>[1]) => void; onClose: () => void }) {
  const given = o.status === "completed";
  const [reason, setReason] = useState<StoreRefundReason>(given ? "faulty" : "not_supplied");
  const [note, setNote] = useState("");
  const [qty, setQty] = useState<Record<string, number>>({});
  const [clientKey] = useState(newClientKey);
  const lines = o.lines.filter((l) => (qty[keyOf(l)] ?? 0) > 0).map((l) => ({ productId: l.productId, variantId: l.variantId, quantity: qty[keyOf(l)] ?? 0 }));
  const allBack = !given || o.lines.every((l) => (l.refundedQty ?? 0) + (qty[keyOf(l)] ?? 0) === l.quantity);
  const amount = (given ? o.lines.reduce((n, l) => n + storeLineValuePaise(l, qty[keyOf(l)] ?? 0), 0) : o.lines.reduce((n, l) => n + l.linePaise - (l.discountPaise ?? 0), 0)) + (allBack ? o.deliveryPaise : 0);
  const ready = note.trim().length >= 3 && (!given || lines.length > 0);
  return (
    <Sec title="Give money back">
      <form className="of-card of-answer" onSubmit={(e) => { e.preventDefault(); if (!busy && ready) onRefund({ reason, note: note.trim(), ...(given ? { lines } : {}), clientKey }); }}>
        {given ? (
          <>
            <div className="of-seg of-seg--wide" role="group" aria-label="Why the refund">{(["faulty", "wrong_item"] as const).map((r) => <button key={r} type="button" disabled={busy} aria-pressed={reason === r} onClick={() => setReason(r)}>{STORE_REFUND_REASON_TEXT[r]}</button>)}</div>
            {o.lines.filter((l) => storeLineQtyLeft(l) > 0).map((l) => (
              <Named key={keyOf(l)} name={lineName(l)}>
                <select className="of-field" value={qty[keyOf(l)] ?? 0} disabled={busy} onChange={(e) => setQty({ ...qty, [keyOf(l)]: Number(e.target.value) })}>
                  {Array.from({ length: storeLineQtyLeft(l) + 1 }, (_, n) => <option key={n} value={n}>{n === 0 ? "They keep it" : `${n} came back`}</option>)}
                </select>
              </Named>
            ))}
            <p className="of-soft">{reason === "faulty" ? "Faulty items do not go back on sale." : "The wrong item goes back on sale."} For a change of mind, use Exchange.</p>
          </>
        ) : <p className="of-soft">The whole order is refunded and cancelled. The items go back on sale.</p>}
        <input className="of-field" value={note} placeholder="What happened?" aria-label="Refund note" maxLength={300} disabled={busy} onChange={(e) => setNote(e.target.value)} />
        <p className="of-soft">Give the money back first, then record it here.</p>
        <div className="of-pair"><button type="button" className="of-btn" disabled={busy} onClick={onClose}>Keep it</button><button type="submit" className="of-go" disabled={busy || !ready}>{`Record ${formatPaise(amount)}`}</button></div>
      </form>
    </Sec>
  );
}

function Exchange({ o, products, busy, onExchange, onClose }: { o: AdminStoreOrder; products: StoreProduct[]; busy: boolean; onExchange: (x: Parameters<OrderActions["exchange"]>[1]) => void; onClose: () => void }) {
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
    <Sec title="Exchange">
      <div className="of-answer">
        <div className="of-price-time">
          <select className="of-field" value={back} aria-label="Item coming back" disabled={busy} onChange={(e) => { setBack(e.target.value); setQuantity(1); }}>{can.map((l) => <option key={keyOf(l)} value={keyOf(l)}>{lineName(l)}</option>)}</select>
          <select className="of-field" value={quantity} aria-label="How many come back" disabled={busy} onChange={(e) => setQuantity(Number(e.target.value))}>{Array.from({ length: storeLineQtyLeft(from) }, (_, n) => <option key={n} value={n + 1}>{n + 1}</option>)}</select>
        </div>
        <Tick on={unused} label="Unused, in its packing, with the bill" disabled={busy} onChange={setUnused} />
        <b>Swap for</b>
        <StoreItemPicker products={products} lines={lines} fitted={false} disabled={busy} onChange={setLines} />
        <div className="of-card of-sum"><div><span>Counts towards it</span><span>{formatPaise(credit)}</span></div><div className="of-sum-all"><span>To pay</span><b>{formatPaise(Math.max(0, diff))}</b></div></div>
        {lines.length > 0 && diff < 0 ? <p className="of-soft" role="status">Choose items of the same price or more. An exchange gives no money back.</p> : null}
        {diff > 0 && lines.length > 0 ? <PayFields value={pay} disabled={busy} onChange={setPay} /> : null}
        <div className="of-pair"><button type="button" className="of-btn" disabled={busy} onClick={onClose}>Not now</button>
          <button type="button" className="of-go" disabled={busy || !unused || lines.length === 0 || diff < 0} onClick={() => onExchange({ productId: from.productId, variantId: from.variantId, quantity, lines, ...(diff > 0 ? { payment: payInput(pay) } : {}), clientKey })}>Exchange</button></div>
      </div>
    </Sec>
  );
}

export function StoreOrderPanel(p: { order: AdminStoreOrder | null; products: StoreProduct[]; visits: FittingVisit[]; isAdmin: boolean; open: boolean; onClose: () => void; act: OrderActions }) {
  const [form, setForm] = useState<"refund" | "exchange" | "cancel" | null>(null);
  const [pay, setPay] = useState<StorePayInput>({ method: "cash" });
  const { busy, said, run } = useSaving();
  const o = p.order;
  if (!o) return null;
  const steps = storeOrderNextSteps(o), open = steps.length > 0, fitted = storeOrderNeedsFitting(o);
  const next = steps.find((s): s is OrderStep => s !== "placed" && s !== "cancelled");
  const finish = steps.includes("completed") && !fitted;
  const canCancel = open && !o.paid;
  const canRefund = p.isAdmin && o.paid && o.status !== "cancelled" && o.lines.some((l) => storeLineQtyLeft(l) > 0);
  const canExchange = p.isAdmin && o.lines.some((l) => storeExchangeProblem(o, l, 1, Date.now()) === null);
  const visits = o.customerId ? p.visits.filter((v) => v.customerId === o.customerId) : p.visits;
  const takeNow = open && !o.paid && next === "completed";
  const payNow = () => void run(() => p.act.pay(o, payInput(pay), finish), finish ? "Paid and done." : "Payment saved.");
  const done = (work: () => Promise<unknown>, words: string) => void run(work, words).then((ok) => { if (ok) setForm(null); });
  return (
    <SidePanel open={p.open} title={o.customerName ?? (o.channel === "counter" ? "Counter sale" : "Order")} sub={`${o.number}, ${storeOrderHeadline(o).toLowerCase()}`} onClose={p.onClose}
      foot={form || !next ? null : takeNow ? <button type="button" className="of-go" disabled={busy} onClick={payNow}>{busy ? "Saving" : `Take ${formatPaise(o.totalPaise)}${finish ? " and finish" : ""}`}</button>
        : <button type="button" className="of-go" disabled={busy} onClick={() => void run(() => p.act.step(o, next), "Saved. The customer is told.")}>{busy ? "Saving" : storeStepAction(next, o.fulfilment, fitted)}</button>}>
      <Reach phone={o.customerPhone} name={o.customerName ?? "the customer"} />
      <Said said={said} />
      {o.channel === "app" ? <Note title={o.fulfilment === "deliver" ? "Deliver to" : `Collects here, code ${o.collectionCode}`}>{o.fulfilment === "deliver" ? o.address ?? "No address given" : "Check the code before you hand it over."}</Note> : null}
      {o.giftNote ? <Note title="Wrap as a gift">{o.giftNote}</Note> : null}
      {o.note ? <Note title="They wrote">{o.note}</Note> : null}
      <div className="of-card of-sum">
        {o.lines.map((l) => <div key={keyOf(l)}><span>{l.quantity > 1 ? `${l.quantity} x ` : ""}{lineName(l)}{l.exchangedQty ? `, ${l.exchangedQty} exchanged` : ""}{l.refundedQty ? `, ${l.refundedQty} refunded` : ""}</span><span>{formatPaise(l.linePaise)}</span></div>)}
        {o.discountPaise > 0 ? <div><span>Discount, {o.discountReason}</span><span>{`- ${formatPaise(o.discountPaise)}`}</span></div> : null}
        {o.exchangeOf ? <div><span>Exchanged from {o.exchangeOf.number}</span><span>{`- ${formatPaise(o.exchangeOf.creditPaise)}`}</span></div> : null}
        {o.deliveryPaise > 0 ? <div><span>Delivery</span><span>{formatPaise(o.deliveryPaise)}</span></div> : null}
        <div className="of-sum-all"><span>{o.paid ? "Paid" : "To pay"}</span><b>{formatPaise(o.totalPaise)}</b></div>
        {o.refunds.map((r) => <div key={r.id}><span>Given back {formatDate(r.at)}: {STORE_REFUND_REASON_TEXT[r.reason]}, {r.note}</span><span>{`- ${formatPaise(r.amountPaise)}`}</span></div>)}
      </div>
      {open && fitted ? (
        <Sec title="Fitting">
          <div className="of-answer">
            {o.fittingDay ? <p className="of-soft">They would like {fitDay(o.fittingDay)}.</p> : null}
            {o.fittingJobId ? null : <p className="of-soft">{visits.length ? "Choose the visit that fits this part." : "Book this customer's car in first. Its visit then shows here."}</p>}
            {visits.length || o.fittingJobId ? (
              <select className="of-field" value={o.fittingJobId ?? ""} aria-label="Visit that fits the part" disabled={busy} onChange={(e) => { const id = e.target.value || null; void run(() => p.act.link(o, id), id ? "It is on that visit." : "It is off the visit."); }}>
                <option value="">No visit chosen</option>
                {o.fittingJobId && !visits.some((v) => v.jobId === o.fittingJobId) ? <option value={o.fittingJobId}>Visit chosen</option> : null}
                {visits.map((v) => <option key={v.jobId} value={v.jobId}>{v.label}</option>)}
              </select>
            ) : null}
            {!o.paid ? <p className="of-soft">Take the payment before fitting starts.</p> : null}
            {o.fittingJobId ? <Rows><Row href={`/jobs/${o.fittingJobId}`} title="The visit" end="Open" /></Rows> : null}
          </div>
        </Sec>
      ) : null}
      {open && !o.paid && !form ? (
        <Sec title="How do they pay?">
          <div className="of-answer"><PayFields value={pay} disabled={busy} onChange={setPay} />{takeNow ? null : <button type="button" className="of-btn" disabled={busy} onClick={payNow}>{`Take ${formatPaise(o.totalPaise)} now`}</button>}</div>
        </Sec>
      ) : null}
      {form === "refund" && canRefund ? <Refund o={o} busy={busy} onRefund={(r) => done(() => p.act.refund(o, r), "Refund saved.")} onClose={() => setForm(null)} /> : null}
      {form === "exchange" && canExchange ? <Exchange o={o} products={p.products} busy={busy} onExchange={(x) => done(() => p.act.exchange(o, x), "Exchanged. The new sale is in the list.")} onClose={() => setForm(null)} /> : null}
      <Rows>
        {o.invoiceId ? <Row href={`/invoices/${o.invoiceId}`} title={o.invoiceNumber ? `Bill ${o.invoiceNumber}` : "Bill"} sub="See, send or print" end="Open" /> : null}
        {canExchange && form !== "exchange" ? <Row onPress={() => setForm("exchange")} title="Exchange" sub={o.exchangeUntil ? `Until ${formatDate(o.exchangeUntil)}, ${STORE_EXCHANGE_DAYS} days` : "Unused items only"} end="Start" /> : null}
        {canRefund && form !== "refund" ? <Row onPress={() => setForm("refund")} title="Give money back" sub="Faulty, wrong or not supplied" end="Refund" /> : null}
        {canCancel ? (form === "cancel"
          ? <Row onPress={() => { if (!busy) done(() => p.act.step(o, "cancelled"), "Cancelled. The items are back on sale."); }} title={`Cancel ${o.number}?`} sub="The items go back on sale and the customer is told" end="Yes, cancel" tone="late" />
          : <Row onPress={() => setForm("cancel")} title="Cancel this order" {...(o.cancelsAt ? { sub: `It cancels by itself on ${formatDate(o.cancelsAt)}` } : {})} end="Cancel" />) : null}
        <Row title={o.channel === "counter" ? "Sold" : "Ordered"} end={formatDateTime(o.createdAt)} tone="plain" />
      </Rows>
    </SidePanel>
  );
}
