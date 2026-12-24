"use client";

// Pieces shared by the Sell screen and an order's exchange: choosing items and saying how the customer paid.
import { useState } from "react";
import type { StoreLineInput, StoreProduct } from "@autodeck/core";
import { formatPaise } from "../lib/format";
import { findStoreItems, itemByCode, type ShelfItem } from "../lib/store-admin";
import type { StorePayInput } from "../lib/store-service";
import { Row, Rows } from "./office-kit";

/** Search by name, or scan: a barcode scanner types the code and presses Enter, which adds the item. */
export function StoreItemPicker(p: { products: StoreProduct[]; lines: StoreLineInput[]; disabled: boolean; fitted?: boolean; onChange: (lines: StoreLineInput[]) => void }) {
  const [text, setText] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const shelf = findStoreItems(p.products, "", p.fitted ?? true);
  const found = text.trim() ? findStoreItems(p.products, text, p.fitted ?? true).slice(0, 8) : [];
  const same = (a: StoreLineInput) => (b: { productId: string; variantId: string }) => a.productId === b.productId && a.variantId === b.variantId;

  const setQty = (item: ShelfItem, quantity: number) => {
    const line = { productId: item.productId, variantId: item.variantId, quantity };
    const at = p.lines.findIndex(same(line));
    p.onChange(quantity <= 0 ? p.lines.filter((_, i) => i !== at) : at < 0 ? [...p.lines, line] : p.lines.map((l, i) => (i === at ? line : l)));
  };
  const add = (item: ShelfItem) => {
    const have = p.lines.find((l) => l.productId === item.productId && l.variantId === item.variantId)?.quantity ?? 0;
    if (have >= item.stock) return setNote(item.stock === 0 ? `${item.name} is out of stock.` : `Only ${item.stock} of ${item.name} left.`);
    setQty(item, have + 1);
    setNote(null); setText("");
  };

  return (
    <div className="of-answer">
      <input className="of-field" value={text} disabled={p.disabled} type="search" placeholder="Scan, or type a name" aria-label="Find an item"
        onChange={(e) => { setText(e.target.value); setNote(null); }}
        onKeyDown={(e) => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          const hit = itemByCode(shelf, text) ?? (found.length === 1 ? found[0] : undefined);
          if (hit) add(hit); else if (text.trim()) setNote(found.length ? "Choose one from the list." : "No item with that name or code.");
        }} />
      {note ? <p className="of-soft" role="status">{note}</p> : null}
      {found.length > 0 ? <Rows>{found.map((i) => <Row key={i.key} {...(p.disabled || i.stock === 0 ? {} : { onPress: () => add(i) })} title={i.name} sub={`${i.stock === 0 ? "Sold out" : `${i.stock} left`}${i.fitted ? ", fitted here" : ""}`} end={formatPaise(i.pricePaise)} tone="plain" />)}</Rows> : null}
      {p.lines.length > 0 ? (
        <div className="of-card of-rows" role="group" aria-label="Items chosen">
          {p.lines.map((l) => {
            const item = shelf.find(same(l));
            if (!item) return null;
            return (
              <div key={item.key} className="of-row">
                <span className="of-row-in"><b>{item.name}</b><small>{formatPaise(item.pricePaise * l.quantity)}</small></span>
                <span className="of-count">
                  <button type="button" aria-label={l.quantity === 1 ? `Remove ${item.name}` : `One less ${item.name}`} disabled={p.disabled} onClick={() => setQty(item, l.quantity - 1)}>-</button>
                  <b aria-label="How many">{l.quantity}</b>
                  <button type="button" aria-label={`One more ${item.name}`} disabled={p.disabled || l.quantity >= item.stock} onClick={() => setQty(item, l.quantity + 1)}>+</button>
                </span>
              </div>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

/** What the chosen lines cost at today's prices. The server prices the sale again. */
export function linesTotal(products: StoreProduct[], lines: StoreLineInput[]): number {
  return lines.reduce((n, l) => n + (products.find((x) => x.id === l.productId)?.pricePaise ?? 0) * l.quantity, 0);
}

export function PayFields(p: { value: StorePayInput; disabled: boolean; onChange: (v: StorePayInput) => void }) {
  const { method, reference = "" } = p.value;
  return (
    <div className="of-answer">
      <div className="of-seg of-seg--wide" role="group" aria-label="How they paid">
        {([["cash", "Cash"], ["upi_manual", "UPI"], ["bank_transfer", "Bank"]] as const).map(([v, l]) => <button key={v} type="button" disabled={p.disabled} aria-pressed={method === v} onClick={() => p.onChange({ ...p.value, method: v })}>{l}</button>)}
      </div>
      {method === "cash" ? null : <input className="of-field" value={reference} aria-label="Payment reference" placeholder="Reference, if you have it" maxLength={60} disabled={p.disabled} onChange={(e) => p.onChange({ ...p.value, reference: e.target.value })} />}
    </div>
  );
}

/** Only what the server needs: no empty reference, none for cash. */
export function payInput(v: StorePayInput): StorePayInput {
  const reference = v.reference?.trim();
  return v.method !== "cash" && reference ? { method: v.method, reference } : { method: v.method };
}
