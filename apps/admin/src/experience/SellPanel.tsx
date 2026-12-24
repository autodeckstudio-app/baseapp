"use client";

// Sell at the counter, in the side panel: scan or find items, take the money, get a bill. Admin only; the server prices the
// sale and checks stock. A lower price needs a reason, which is saved with the sale (owner, 23 Dec 2026).
import { useRef, useState } from "react";
import type { StoreLineInput, StoreProduct } from "@autodeck/core";
import { PayFields, StoreItemPicker, linesTotal, payInput } from "./store-parts";
import { formatPaise } from "../lib/format";
import { rupeesInput } from "../lib/store-admin";
import { newClientKey, type AdminStoreOrder, type StorePayInput } from "../lib/store-service";
import { Note, Row, Rows, Sec } from "./office-kit";
import { SidePanel } from "./SidePanel";
import { Said, useSaving } from "./use-saving";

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

type SaleInput = NonNullable<ReturnType<typeof saleToInput>["input"]>;
/** The draft stays when the panel is closed by mistake. The same key is sent until a sale goes through, so a retry never sells twice. */
export function SellPanel(p: { open: boolean; products: StoreProduct[] | null; /** Why the shelf cannot be read: nothing can be sold, so no form is drawn. */ problem?: string | null; isAdmin: boolean; onClose: () => void; findCustomer: (phone: string) => Promise<{ id: string; name: string } | null>; sell: (input: SaleInput & { clientKey: string }) => Promise<AdminStoreOrder> }) {
  const [d, setD] = useState<SaleDraft>(emptySale);
  const [lower, setLower] = useState(false);
  const [sold, setSold] = useState<AdminStoreOrder | null>(null);
  const key = useRef("");
  const { busy, said, run } = useSaving();
  const products = p.products ?? [];
  const stuck = p.products === null && !sold ? p.problem ?? null : null;
  const set = (patch: Partial<SaleDraft>) => setD((x) => ({ ...x, ...patch }));
  const subtotal = linesTotal(products, d.lines);
  const checked = saleToInput(d, subtotal);
  const fitted = d.lines.some((l) => products.find((x) => x.id === l.productId)?.fittedAtStudio);
  const phone = (value: string) => {
    set({ phone: value });
    if (value.replace(/\D/g, "").length >= 10) void p.findCustomer(value).then((c) => { if (c) setD((x) => (x.phone === value ? { ...x, customer: c } : x)); }).catch(() => undefined);
  };
  const sell = () => {
    if (!checked.input || busy) return;
    const input = checked.input;
    if (!key.current) key.current = newClientKey();
    void run(async () => { setSold(await p.sell({ ...input, clientKey: key.current })); key.current = ""; }, "");
  };
  const again = () => { setSold(null); setLower(false); setD(emptySale()); };

  return (
    <SidePanel open={p.open} title={sold ? "Sold" : "Sell"} sub={sold ? sold.number : "At the counter"} onClose={p.onClose}
      foot={!p.isAdmin || stuck ? null : sold ? <button type="button" className="of-go" onClick={again}>New sale</button>
        : <button type="button" className="of-go" disabled={busy || !checked.input} onClick={sell}>{busy ? "Saving" : `Take ${formatPaise(checked.totalPaise ?? subtotal)}`}</button>}>
      {!p.isAdmin ? <Note title="Only the owner sells at the counter" /> : stuck ? <Note title={stuck} /> : sold ? (
        <>
          <Note title={`${formatPaise(sold.totalPaise)} ${sold.totalPaise ? "taken" : "to pay"}`}>{sold.status !== "completed" ? "Kept for fitting. Open the order to choose the visit." : "The bill is made."}</Note>
          {sold.invoiceId ? <Rows><Row href={`/invoices/${sold.invoiceId}`} title={sold.invoiceNumber ? `Bill ${sold.invoiceNumber}` : "Bill"} sub="See, send or print" end="Open" /></Rows> : null}
        </>
      ) : (
        <>
          <Sec title="What are they buying?">
            {p.products === null ? <p className="of-soft" role="status">Loading</p> : products.length === 0 ? <Note title="No items yet">Add them to the shelf first.</Note>
              : <StoreItemPicker products={products} lines={d.lines} disabled={busy} onChange={(lines) => set({ lines })} />}
          </Sec>
          <Sec title="Who, if they like">
            {d.customer ? <Rows><Row onPress={() => set({ customer: null, phone: "" })} title={d.customer.name} end="Change" /></Rows> : (
              <div className="of-answer">
                <input className="of-field" value={d.phone} inputMode="tel" placeholder="Mobile number" aria-label="Customer mobile number" disabled={busy} maxLength={16} onChange={(e) => phone(e.target.value)} />
                <input className="of-field" value={d.name} placeholder="Name on the bill" aria-label="Name on the bill" disabled={busy} maxLength={80} onChange={(e) => set({ name: e.target.value })} />
              </div>
            )}
          </Sec>
          <Sec title="Payment" end={lower ? null : <button type="button" className="of-link" disabled={busy} onClick={() => setLower(true)}>Give a discount</button>}>
            <div className="of-answer">
              {lower ? (
                <div className="of-price-time">
                  <input className="of-field" value={d.discount} inputMode="decimal" placeholder="Less, ₹" aria-label="Discount in rupees" disabled={busy} onChange={(e) => set({ discount: e.target.value })} />
                  <input className="of-field" value={d.reason} placeholder="Why" aria-label="Reason for the discount" maxLength={200} disabled={busy} onChange={(e) => set({ reason: e.target.value })} />
                </div>
              ) : null}
              {checked.totalPaise === 0 ? null : <PayFields value={d.pay} disabled={busy} onChange={(pay) => set({ pay })} />}
              {fitted ? <p className="of-soft">Paid now, fitted later. The part is kept for this customer.</p> : null}
              {checked.error && d.lines.length > 0 ? <p className="of-soft" role="status">{checked.error}</p> : null}
              {said && !said.ok ? <Said said={{ ok: false, text: `${said.text} Look in Orders before you try again.` }} /> : null}
            </div>
          </Sec>
        </>
      )}
    </SidePanel>
  );
}
