"use client";

// Sell at the counter: scan or find items, take the money, get a bill. Admin only; the server prices the sale and checks stock.
// A lower price needs a reason, which is saved with the sale (owner, 23 Dec 2026).
import { useState } from "react";
import type { StoreLineInput, StoreProduct } from "@autodeck/core";
import { PageHead } from "./Office";
import { PayFields, StoreItemPicker, linesTotal, payInput } from "./store-parts";
import { formatPaise } from "../lib/format";
import { rupeesInput } from "../lib/store-admin";
import type { AdminStoreOrder, StorePayInput } from "../lib/store-service";

export interface SaleDraft { lines: StoreLineInput[]; phone: string; name: string; customer: { id: string; name: string } | null; discount: string; reason: string; pay: StorePayInput }
export const emptySale = (): SaleDraft => ({ lines: [], phone: "", name: "", customer: null, discount: "", reason: "", pay: { method: "cash" } });

/** The sale as the server expects it, less its key, or the first thing to fix. */
export function saleToInput(d: SaleDraft, subtotalPaise: number) {
  if (d.lines.length === 0) return { error: "Add an item." };
  const discountPaise = d.discount.trim() ? rupeesInput(d.discount, true) : 0;
  if (discountPaise === null) return { error: "Type the discount in rupees." };
  if (discountPaise > subtotalPaise) return { error: "The discount is more than the price." };
  if (discountPaise > 0 && d.reason.trim().length < 3) return { error: "Say why the price is lower." };
  const phone = d.phone.replace(/[^\d+]/g, "");
  if (phone && !/^\+?\d{10,13}$/.test(phone)) return { error: "The mobile number needs 10 digits." };
  return {
    totalPaise: subtotalPaise - discountPaise,
    input: {
      lines: d.lines,
      ...(d.customer ? { customerId: d.customer.id } : { ...(d.name.trim() ? { buyerName: d.name.trim() } : {}), ...(phone ? { buyerPhone: phone } : {}) }),
      ...(discountPaise > 0 ? { discountPaise, discountReason: d.reason.trim() } : {}),
      ...(subtotalPaise > discountPaise ? { payment: payInput(d.pay) } : {}),
    },
  };
}

export function CounterSaleView(p: {
  products: StoreProduct[];
  isAdmin: boolean;
  loading: boolean;
  busy: boolean;
  error: string | null;
  message: string | null;
  sold: AdminStoreOrder | null;
  draft: SaleDraft;
  onDraft: (d: SaleDraft) => void;
  onFindCustomer: (phone: string) => void;
  onSell: (input: NonNullable<ReturnType<typeof saleToInput>["input"]>) => void;
  onNew: () => void;
  onOpenBill: (id: string) => void;
}) {
  const [lower, setLower] = useState(false);
  const d = p.draft;
  const set = (patch: Partial<SaleDraft>) => p.onDraft({ ...d, ...patch });
  const subtotal = linesTotal(p.products, d.lines);
  const checked = saleToInput(d, subtotal);
  const fitted = d.lines.some((l) => p.products.find((x) => x.id === l.productId)?.fittedAtStudio);

  return (
    <div className="ax-page">
      <PageHead eyebrow="Store" title="Sell" />
      {p.error && <p className="ax-status-msg ax-status-msg--warn" role="alert">{p.error}</p>}
      {p.message && <p className="ax-status-msg">{p.message}</p>}
      {p.sold ? (
        <section className="ax-panel" role="status">
          <span className="ax-label">Sold · {p.sold.number}</span>
          <p style={{ margin: "8px 0" }}>{formatPaise(p.sold.totalPaise)} {p.sold.totalPaise ? "taken" : "to pay"}. Bill {p.sold.invoiceNumber}.</p>
          {p.sold.status !== "completed" ? <p className="ax-note">Kept for fitting. Choose the visit in Orders.</p> : null}
          <div className="ax-panel-actions">
            <button type="button" className="ax-button ax-button--primary" onClick={() => { setLower(false); p.onNew(); }}>New sale</button>
            {p.sold.invoiceId ? <button type="button" className="ax-button" onClick={() => p.onOpenBill(p.sold!.invoiceId!)}>Open bill</button> : null}
          </div>
        </section>
      ) : !p.isAdmin ? <p className="ax-note">Only the admin sells at the counter.</p> : (
        <div className="ax-detail">
          <div className="ax-detail-main">
            <section className="ax-panel">
              <span className="ax-label">Items</span>
              {p.loading ? <div className="ax-skel ax-skel--row" /> : p.products.length === 0 ? <p className="ax-note">No items yet. Add them in Products.</p>
                : <StoreItemPicker products={p.products} lines={d.lines} disabled={p.busy} onChange={(lines) => set({ lines })} />}
            </section>
          </div>
          <div className="ax-detail-side">
            <section className="ax-panel">
              <span className="ax-label">Customer (optional)</span>
              <div className="ax-form-section">
                {d.customer ? (
                  <div className="kv"><span>{d.customer.name}</span><button type="button" className="ax-svc-link" disabled={p.busy} onClick={() => set({ customer: null, phone: "" })}>Change</button></div>
                ) : (
                  <>
                    <input value={d.phone} inputMode="tel" placeholder="Mobile number" aria-label="Customer mobile number" disabled={p.busy} maxLength={16}
                      onChange={(e) => { set({ phone: e.target.value }); if (e.target.value.replace(/\D/g, "").length >= 10) p.onFindCustomer(e.target.value); }} />
                    <input value={d.name} placeholder="Name on the bill" aria-label="Name on the bill" disabled={p.busy} maxLength={80} onChange={(e) => set({ name: e.target.value })} />
                  </>
                )}
              </div>
            </section>
            <section className="ax-panel">
              <span className="ax-label">Payment</span>
              <div className="ax-form-section">
                {lower ? (
                  <>
                    <label className="ax-note">Discount (₹)
                      <input value={d.discount} inputMode="decimal" aria-label="Discount in rupees" disabled={p.busy} onChange={(e) => set({ discount: e.target.value })} />
                    </label>
                    <input value={d.reason} placeholder="Why is it lower?" aria-label="Reason for the discount" maxLength={200} disabled={p.busy} onChange={(e) => set({ reason: e.target.value })} />
                  </>
                ) : <button type="button" className="ax-svc-link" disabled={p.busy} onClick={() => setLower(true)}>Give a discount</button>}
                <div className="kv"><span>To pay</span><strong className="ax-data">{formatPaise(checked.totalPaise ?? subtotal)}</strong></div>
                {checked.totalPaise === 0 ? null : <PayFields value={d.pay} disabled={p.busy} onChange={(pay) => set({ pay })} />}
                {fitted ? <p className="ax-note">Paid now, fitted later. The part is kept for this customer.</p> : null}
                {checked.error && d.lines.length > 0 ? <p className="ax-note" role="status">{checked.error}</p> : null}
                <button type="button" className="ax-button ax-button--primary" disabled={p.busy || !checked.input} onClick={() => checked.input && p.onSell(checked.input)}>
                  {p.busy ? "Saving" : `Take ${formatPaise(checked.totalPaise ?? subtotal)}`}
                </button>
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
