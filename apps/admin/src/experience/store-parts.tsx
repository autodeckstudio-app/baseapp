"use client";

// Pieces shared by the Sell screen and an order's exchange: choosing items and saying how the customer paid.
import { useState } from "react";
import type { StoreLineInput, StoreProduct } from "@autodeck/core";
import { formatPaise } from "../lib/format";
import { findStoreItems, itemByCode, type ShelfItem } from "../lib/store-admin";
import type { StorePayInput } from "../lib/store-service";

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
    <div className="ax-form-section">
      <input value={text} disabled={p.disabled} type="search" placeholder="Scan a barcode, or type a name or code" aria-label="Find an item"
        onChange={(e) => { setText(e.target.value); setNote(null); }}
        onKeyDown={(e) => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          const hit = itemByCode(shelf, text) ?? (found.length === 1 ? found[0] : undefined);
          if (hit) add(hit); else if (text.trim()) setNote(found.length ? "Choose one from the list." : "No item with that name or code.");
        }} />
      {note ? <p className="ax-note" role="status">{note}</p> : null}
      {found.length > 0 ? (
        <ul className="ax-list ax-store-list">
          {found.map((i) => (
            <li key={i.key} className="ax-list-row">
              <span className="ax-slot-main">
                <button type="button" className="ax-svc-link" disabled={p.disabled || i.stock === 0} onClick={() => add(i)}>{i.name}</button>
                <span className="ax-sub">{i.stock === 0 ? "Out of stock" : `${i.stock} left`}{i.fitted ? " · fitted here" : ""}</span>
              </span>
              <span className="ax-slot-amt">{formatPaise(i.pricePaise)}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {p.lines.length > 0 ? (
        <ul className="ax-list ax-store-list" aria-label="Items chosen">
          {p.lines.map((l) => {
            const item = shelf.find(same(l));
            if (!item) return null;
            return (
              <li key={item.key} className="ax-list-row">
                <span className="ax-slot-main">
                  <span className="ax-person-name">{item.name}</span>
                  <span className="ax-store-qty">
                    <button type="button" className="ax-svc-link" aria-label={`One less ${item.name}`} disabled={p.disabled} onClick={() => setQty(item, l.quantity - 1)}>{l.quantity === 1 ? "Remove" : "Less"}</button>
                    <span aria-label="Quantity">{l.quantity}</span>
                    <button type="button" className="ax-svc-link" aria-label={`One more ${item.name}`} disabled={p.disabled || l.quantity >= item.stock} onClick={() => setQty(item, l.quantity + 1)}>More</button>
                  </span>
                </span>
                <span className="ax-slot-amt">{formatPaise(item.pricePaise * l.quantity)}</span>
              </li>
            );
          })}
        </ul>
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
    <div className="ax-form-pair">
      <select value={method} aria-label="How they paid" disabled={p.disabled} onChange={(e) => p.onChange({ ...p.value, method: e.target.value as StorePayInput["method"] })}>
        <option value="cash">Cash</option>
        <option value="upi_manual">UPI</option>
        <option value="bank_transfer">Bank transfer</option>
      </select>
      {method === "cash" ? null : (
        <input value={reference} aria-label="Payment reference" placeholder="Reference (optional)" maxLength={60} disabled={p.disabled} onChange={(e) => p.onChange({ ...p.value, reference: e.target.value })} />
      )}
    </div>
  );
}

/** Only what the server needs: no empty reference, none for cash. */
export function payInput(v: StorePayInput): StorePayInput {
  const reference = v.reference?.trim();
  return v.method !== "cash" && reference ? { method: v.method, reference } : { method: v.method };
}
